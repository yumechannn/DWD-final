export function $<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Missing element #${id}`);
  }
  return el as T;
}

export function switchView(viewId: string): void {
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
  $(`view-${viewId}`).classList.add("active");
}

let toastTimer: number | undefined;

export function showToast(message: string): void {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.remove("hidden");
  if (toastTimer !== undefined) {
    window.clearTimeout(toastTimer);
  }
  toastTimer = window.setTimeout(() => {
    toast.classList.add("hidden");
  }, 2600);
}