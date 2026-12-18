// The Monday 00:00 UTC that starts the week of `now`: one veille per week.
// UTC because the server does not know the user's time zone; a few hours'
// difference does not matter for a weekly digest.
export const weekStart = (now = new Date()): Date => {
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day;
};
