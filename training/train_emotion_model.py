"""
Fine-tune RoBERTa on GoEmotions (simplified: 27 emotions + neutral = 28 labels)
for multi-label emotion classification.

What it does:
  1. Loads GoEmotions with its official train / validation / test split
     (43,410 / 5,426 / 5,427 examples).
  2. Fine-tunes roberta-base with a 28-label multi-label head (sigmoid + BCE loss).
  3. Keeps the best epoch by validation macro-F1.
  4. Tunes the decision threshold on the VALIDATION set (never on test).
  5. Reports per-emotion precision / recall / F1 on the TEST set,
     at threshold 0.5 and at the tuned threshold.
  6. Saves the model, tokenizer, threshold and reports to --out.

Setup (once):
  pip install "transformers>=4.41" datasets scikit-learn torch accelerate

Run (the command used for the final model):
  python train_emotion_model.py --epochs 5 --class_weights --out ./models/emotion-roberta
  (Mac M-series: a few hours. Google Colab T4 GPU: roughly 30-45 minutes.)

GoEmotions is a public dataset, so training on Colab sends no user data anywhere.
"""

import argparse
import inspect
import json
import math
import os

import numpy as np
import torch
from datasets import Sequence, Value, load_dataset
import torch.nn.functional as F
from sklearn.metrics import (accuracy_score, classification_report, f1_score,
                             precision_score, recall_score)
from transformers import (
    AutoModelForSequenceClassification,
    AutoTokenizer,
    DataCollatorWithPadding,
    Trainer,
    TrainingArguments,
    set_seed,
)


def parse_args():
    p = argparse.ArgumentParser()
    p.add_argument("--model", default="roberta-base")
    p.add_argument("--out", default="./models/emotion-roberta")
    p.add_argument("--epochs", type=float, default=3)
    p.add_argument("--batch", type=int, default=16)
    p.add_argument("--lr", type=float, default=2e-5)
    p.add_argument("--max_len", type=int, default=128)
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--class_weights", action="store_true",
                   help="give rare emotions (grief, pride, relief, nervousness...) more weight")
    return p.parse_args()


class WeightedTrainer(Trainer):
    """Trainer whose multi-label loss gives rare emotions more weight (pos_weight)."""

    def __init__(self, *a, pos_weight=None, **kw):
        super().__init__(*a, **kw)
        self.pos_weight = pos_weight

    def compute_loss(self, model, inputs, return_outputs=False, **kwargs):
        labels = inputs["labels"]
        outputs = model(**{k: v for k, v in inputs.items() if k != "labels"})
        logits = outputs.logits.float()
        loss = F.binary_cross_entropy_with_logits(
            logits, labels.float(), pos_weight=self.pos_weight.to(logits.device))
        return (loss, outputs) if return_outputs else loss


def sigmoid(x):
    return 1.0 / (1.0 + np.exp(-x))


def scores(y_true, y_pred):
    return {
        "micro_f1": f1_score(y_true, y_pred, average="micro", zero_division=0),
        "macro_f1": f1_score(y_true, y_pred, average="macro", zero_division=0),
        "weighted_f1": f1_score(y_true, y_pred, average="weighted", zero_division=0),
        "micro_precision": precision_score(y_true, y_pred, average="micro", zero_division=0),
        "micro_recall": recall_score(y_true, y_pred, average="micro", zero_division=0),
    }


def main():
    args = parse_args()
    set_seed(args.seed)
    os.makedirs(args.out, exist_ok=True)

    if torch.cuda.is_available():
        device_name = "cuda (" + torch.cuda.get_device_name(0) + ")"
    elif torch.backends.mps.is_available():
        device_name = "mps (Apple GPU)"
    else:
        device_name = "cpu (this will be slow)"
    print("Training device:", device_name)

    # ---- 1. Data -------------------------------------------------------------
    ds = load_dataset("google-research-datasets/go_emotions", "simplified")
    label_names = ds["train"].features["labels"].feature.names  # 28 names, neutral last
    num_labels = len(label_names)
    print({split: len(ds[split]) for split in ds}, "| labels:", num_labels)

    tokenizer = AutoTokenizer.from_pretrained(args.model)

    def preprocess(batch):
        enc = tokenizer(batch["text"], truncation=True, max_length=args.max_len)
        # list of label ids  ->  28-dim multi-hot float vector
        enc["labels"] = [
            [1.0 if i in example_labels else 0.0 for i in range(num_labels)]
            for example_labels in batch["labels"]
        ]
        return enc

    ds_tok = ds.map(preprocess, batched=True, remove_columns=ds["train"].column_names)
    # Store labels explicitly as float32 (multi-label BCE loss needs float targets)
    ds_tok = ds_tok.cast_column("labels", Sequence(Value("float32")))

    pad_collator = DataCollatorWithPadding(tokenizer)

    def collate(features):
        batch = pad_collator(features)
        # Some library versions turn the labels back into integers here; force float.
        batch["labels"] = batch["labels"].to(torch.float32)
        return batch

    # ---- 2. Model ------------------------------------------------------------
    model = AutoModelForSequenceClassification.from_pretrained(
        args.model,
        num_labels=num_labels,
        problem_type="multi_label_classification",
        id2label={i: n for i, n in enumerate(label_names)},
        label2id={n: i for i, n in enumerate(label_names)},
    )

    def compute_metrics(eval_pred):
        logits, labels = eval_pred
        preds = (sigmoid(logits) >= 0.5).astype(int)
        return scores(labels.astype(int), preds)

    # Warmup = first 10% of training steps (computed by hand: works on every version)
    steps_per_epoch = math.ceil(len(ds_tok["train"]) / args.batch)
    warmup_steps = int(0.1 * steps_per_epoch * args.epochs)

    common = dict(
        output_dir=os.path.join(args.out, "checkpoints"),
        save_strategy="epoch",
        load_best_model_at_end=True,
        metric_for_best_model="macro_f1",
        greater_is_better=True,
        learning_rate=args.lr,
        per_device_train_batch_size=args.batch,
        per_device_eval_batch_size=args.batch * 2,
        num_train_epochs=args.epochs,
        weight_decay=0.01,
        warmup_steps=warmup_steps,
        logging_steps=100,
        save_total_limit=2,
        seed=args.seed,
        report_to="none",
        fp16=torch.cuda.is_available(),
    )
    # Setting names differ between transformers versions (v4 vs v5):
    # use whichever name this installed version accepts.
    accepted = set(inspect.signature(TrainingArguments.__init__).parameters)
    if "eval_strategy" in accepted:
        common["eval_strategy"] = "epoch"
    else:
        common["evaluation_strategy"] = "epoch"
    dropped = [k for k in common if k not in accepted]
    if dropped:
        print("Note: this transformers version does not support, skipping:", dropped)
    training_args = TrainingArguments(**{k: v for k, v in common.items() if k in accepted})

    trainer_kwargs = dict(
        model=model,
        args=training_args,
        train_dataset=ds_tok["train"],
        eval_dataset=ds_tok["validation"],
        data_collator=collate,
        compute_metrics=compute_metrics,
    )
    if args.class_weights:
        # Rare emotions get a bigger loss weight: sqrt(negatives / positives), capped at 10.
        counts = np.zeros(num_labels)
        for example_labels in ds["train"]["labels"]:
            for idx in example_labels:
                counts[idx] += 1
        n = len(ds["train"])
        pos_weight = np.clip(np.sqrt((n - counts) / np.maximum(counts, 1)), 1.0, 10.0)
        print("Class weights:", {label_names[j]: round(float(pos_weight[j]), 2) for j in range(num_labels)})
        trainer = WeightedTrainer(pos_weight=torch.tensor(pos_weight, dtype=torch.float32),
                                  **trainer_kwargs)
    else:
        trainer = Trainer(**trainer_kwargs)

    # ---- 3. Train ------------------------------------------------------------
    train_result = trainer.train()
    print("Training finished:", train_result.metrics)

    # ---- 4. Tune thresholds on VALIDATION (never on test) --------------------
    val = trainer.predict(ds_tok["validation"])
    val_probs = sigmoid(val.predictions)
    val_true = val.label_ids.astype(int)
    grid = [round(float(t), 2) for t in np.arange(0.05, 0.96, 0.05)]

    # (a) one global threshold for all emotions
    best_t, best_f1 = 0.5, -1.0
    for t in grid:
        f1 = f1_score(val_true, (val_probs >= t).astype(int), average="macro", zero_division=0)
        if f1 > best_f1:
            best_t, best_f1 = t, f1
    print(f"Best global validation threshold: {best_t}  (val macro-F1 {best_f1:.4f})")

    # (b) a separate threshold for each emotion
    per_class = np.full(num_labels, best_t)
    for j in range(num_labels):
        if val_true[:, j].sum() == 0:
            continue  # no examples of this emotion in validation: keep global threshold
        best_j, best_fj = best_t, -1.0
        for t in grid:
            fj = f1_score(val_true[:, j], (val_probs[:, j] >= t).astype(int), zero_division=0)
            if fj > best_fj:
                best_j, best_fj = t, fj
        per_class[j] = best_j
    val_pc_f1 = f1_score(val_true, (val_probs >= per_class).astype(int), average="macro", zero_division=0)
    print(f"Per-emotion thresholds: val macro-F1 {val_pc_f1:.4f}")

    # ---- 5. Final evaluation on TEST -----------------------------------------
    test = trainer.predict(ds_tok["test"])
    test_probs = sigmoid(test.predictions)
    test_true = test.label_ids.astype(int)

    results = {"device": device_name, "base_model": args.model, "epochs": args.epochs,
               "learning_rate": args.lr, "class_weights": args.class_weights,
               "tuned_threshold": best_t,
               "per_class_thresholds": {label_names[j]: float(per_class[j]) for j in range(num_labels)},
               "val_macro_f1_global_threshold": best_f1,
               "val_macro_f1_per_class_thresholds": val_pc_f1}

    # Accuracy, two ways (multi-label tasks have no single "accuracy"):
    #  - top1: the model's single most likely emotion is one of the true emotions.
    #    This matches how the app uses the model (top emotion goes into the Llama prompt).
    #  - exact match: the full predicted set equals the true set exactly (very strict).
    top1 = test_probs.argmax(axis=1)
    results["top1_accuracy"] = float(test_true[np.arange(len(top1)), top1].mean())

    report_text = f"\nTop-1 accuracy (top emotion is correct): {results['top1_accuracy']:.4f}\n"
    for name, t in [("threshold_0.5", 0.5), (f"threshold_{best_t}", best_t),
                    ("per_class_thresholds", per_class)]:
        pred = (test_probs >= t).astype(int)
        results[name] = scores(test_true, pred)
        results[name]["exact_match_accuracy"] = float(accuracy_score(test_true, pred))
        report_text += f"\n===== TEST SET REPORT ({name}) =====\n"
        report_text += f"Exact-match accuracy: {results[name]['exact_match_accuracy']:.4f}\n"
        report_text += classification_report(test_true, pred, target_names=label_names,
                                              digits=3, zero_division=0)
    print(report_text)
    print(json.dumps(results, indent=2))

    # ---- 6. Save everything --------------------------------------------------
    trainer.save_model(args.out)
    tokenizer.save_pretrained(args.out)
    with open(os.path.join(args.out, "threshold.json"), "w") as f:
        json.dump({"threshold": best_t,
                   "per_class": {label_names[j]: float(per_class[j]) for j in range(num_labels)}},
                  f, indent=2)
    with open(os.path.join(args.out, "test_report.txt"), "w") as f:
        f.write(report_text)
    with open(os.path.join(args.out, "metrics.json"), "w") as f:
        json.dump(results, f, indent=2)
    with open(os.path.join(args.out, "training_log.json"), "w") as f:
        json.dump(trainer.state.log_history, f, indent=2)
    print("Saved model and reports to", os.path.abspath(args.out))


if __name__ == "__main__":
    main()
