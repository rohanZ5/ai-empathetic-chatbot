# Training the emotion model

`train_emotion_model.py` fine-tunes **roberta-base** on **GoEmotions** (simplified: 27 emotions + neutral = 28 labels) as a multi-label classifier: sigmoid outputs and binary cross-entropy loss, with optional class weights for rare emotions.

- Uses the official train / validation / test split (43,410 / 5,426 / 5,427 examples).
- Keeps the best epoch by validation macro-F1.
- Tunes one global threshold and a separate threshold per emotion on the **validation** set only.
- Evaluates once on the **test** set.

GoEmotions is a public dataset, so training sends no user data anywhere.

## Setup

```bash
pip install "transformers>=4.41" datasets scikit-learn torch accelerate
```

A CUDA GPU is strongly recommended. The final model was trained on **Google Colab with a Tesla T4** (about 30–45 minutes); an Apple Silicon Mac takes a few hours.

## Command used for the final model

```bash
python train_emotion_model.py --epochs 5 --class_weights --out ./models/emotion-roberta
```

Other settings are the script's defaults: learning rate 2e-5 (`--lr`), batch size 16 (`--batch`), maximum length 128 (`--max_len`), seed 42 (`--seed`), base model `roberta-base` (`--model`).

`--out` is relative to the folder you run the command from:
- **On Colab:** download the resulting `models/emotion-roberta` folder.
- **Run from inside `training/`:** the model lands in `training/models/emotion-roberta/`. That folder is git-ignored.

Either way, copy the folder to `models/emotion-roberta/` at the **project root**, which is where the app loads it from.

## Output

The `--out` folder receives:

| File | Contents |
|---|---|
| `model.safetensors`, `config.json`, `tokenizer.json`, `tokenizer_config.json`, `training_args.bin` | The model and tokenizer, loaded by the Flask AI service |
| `threshold.json` | The global threshold and the per-emotion thresholds, used by the app to decide which emotions are detected |
| `metrics.json` | Test-set scores (micro/macro/weighted F1, precision, recall, exact-match and top-1 accuracy) at threshold 0.5, at the tuned global threshold and with per-emotion thresholds |
| `test_report.txt` | Per-emotion precision / recall / F1 on the test set |
| `training_log.json` | Loss and validation metrics logged during training |
| `checkpoints/` | Intermediate checkpoints (not needed by the app) |

## Results of the final model

[`results/`](results/) holds the `metrics.json`, `test_report.txt`, `threshold.json` and `training_log.json` of the model used by the app. The summary is in the main [README](../README.md#evaluation-results): macro F1 0.525, micro F1 0.600, weighted F1 0.602, top-1 accuracy 60.3%, exact-match accuracy 39.8% (per-emotion thresholds).
