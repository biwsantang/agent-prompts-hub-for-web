/** Reject private workflow execution paths before proxying to Next.js. */
export function isBlockedWorkflowPath(target) {
  try {
    let path = target.split("?", 1)[0];
    if (/%(?![0-9a-f]{2})/i.test(path)) return true;
    for (let i = 0; i < 5; i++) {
      if (!/%[0-9a-f]{2}/i.test(path)) break;
      const decoded = decodeURIComponent(path);
      if (decoded === path) break;
      path = decoded;
    }
    // Reject unresolved nested escapes rather than guessing how downstream decoders treat them.
    if (/%[0-9a-f]{2}/i.test(path)) return true;
    path = new URL(
      path.replaceAll("\\", "/"),
      "http://internal.invalid",
    ).pathname.toLowerCase();
    return (
      path === "/.well-known/workflow" ||
      path.startsWith("/.well-known/workflow/")
    );
  } catch {
    return true;
  }
}
