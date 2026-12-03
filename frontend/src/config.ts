/** The app's name and tagline. Change them here only. */
export const APP_NAME = 'Code City'
export const APP_TAGLINE = 'See any repository as a city.'

/** The showcase repo shown as the live model city on the home page. */
export const HOME_REPO = 'scikit-learn/scikit-learn'

/** The backend's default limits, for the About page. Keep in sync with backend/app/config.py. */
export const LIMITS = {
  repoMegabytes: 200,
  files: 5000,
  commits: 1000,
  timeoutSeconds: 60,
  analysesPerVisitor: 5,
  analysesWindowMinutes: 10,
}
