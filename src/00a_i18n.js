// Shared helpers for English interface labels.
const I18N = {
  lang: 'en',
  en: () => true,
  t: label => label,
  live(element, label) {
    element.dataset.label = label;
    element.textContent = label;
    return element;
  },
  notices: {
    Time: 'TIME',
    Weather: 'WEATHER',
    Runs: 'RUN',
    Mountain: 'MOUNTAIN',
    Encounters: 'ENCOUNTER',
    Views: 'VIEW',
    'Time-lapse': 'TIME-LAPSE',
    "Today's mountain": "TODAY'S MOUNTAIN",
  },
};
