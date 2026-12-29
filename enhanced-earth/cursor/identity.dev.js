// Simulated local viewer for development. Invented fields only. No email.
// Set DEV_VIEWER to null to see the signed-out state.

/** @type {import("./identity.js").DevViewer | null} */
export const DEV_VIEWER = {
  sub: "user:dev",
  name: "Dev Viewer",
  teamId: 1,
  teamRole: "admin",
};
