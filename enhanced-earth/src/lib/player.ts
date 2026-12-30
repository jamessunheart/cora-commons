/** Stable row key for a signed-in viewer. Never shown in the app. */
export function ownerKey(stage: string, sub: string): string {
  return stage === "preview" ? `preview:${sub}` : sub;
}
