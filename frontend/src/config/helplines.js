// All helpline numbers shown in the frontend (CrisisBanner, the "Need help now?" dialog and Find Help).
// Keep in sync with backend/safety_config.py (UMANG_HELPLINE, NATIONAL_HELPLINE, RESCUE_EMERGENCY,
// POLICE_EMERGENCY), which puts the same numbers in the crisis message sent by the AI service.
// TODO: verify the Umang number before release.

export const RESCUE_EMERGENCY = '1122';
export const POLICE_EMERGENCY = '15';
export const NATIONAL_HELPLINE = '1166';
export const UMANG_HELPLINE = '0311-7786264';
export const EDHI_AMBULANCE = '115';
export const TELE_TABEEB = '1123';
export const SINDH_MENTAL_HEALTH = '021-111-117-642';

/** "tel:" link for a number as written above (spaces and dashes removed). */
export const tel = (number) => `tel:${number.replace(/[^\d+]/g, '')}`;

/** Contacts listed on the Find Help page; `urgent` ones are styled as emergencies. */
export const PK_HOTLINES = [
  {
    name: `Rescue ${RESCUE_EMERGENCY}`,
    detail: 'Emergency ambulance & rescue · nationwide priority',
    href: tel(RESCUE_EMERGENCY),
    urgent: true,
  },
  {
    name: `Police ${POLICE_EMERGENCY}`,
    detail: 'Police emergency · Pakistan',
    href: tel(POLICE_EMERGENCY),
    urgent: true,
  },
  {
    name: `Edhi Ambulance ${EDHI_AMBULANCE}`,
    detail: 'Edhi Foundation emergency ambulance',
    href: tel(EDHI_AMBULANCE),
    urgent: true,
  },
  {
    name: `National Helpline ${NATIONAL_HELPLINE}`,
    detail: 'National helpline · Pakistan',
    href: tel(NATIONAL_HELPLINE),
  },
  {
    name: `Tele-Tabeeb ${TELE_TABEEB}`,
    detail: 'Free 24/7 doctor & mental health counselling (SIEHS)',
    href: tel(TELE_TABEEB),
  },
  {
    name: 'Umang Helpline',
    detail: `24/7 mental health helpline · clinical psychologists · ${UMANG_HELPLINE}`,
    href: tel(UMANG_HELPLINE),
  },
  {
    name: 'Sindh Mental Health Authority',
    detail: 'Helpline · Karachi / Hyderabad · 9am–5pm',
    href: tel(SINDH_MENTAL_HEALTH),
  },
];
