export const DAILY_AI_CREDITS = 20;
export const MARLINE_MIN_CREDITS_PER_MESSAGE = 3;

export function isMarlineCreditLimitReached(remainingCredits: number): boolean {
  return remainingCredits < MARLINE_MIN_CREDITS_PER_MESSAGE;
}
