import { navigate } from "../router.js";
import { onMetadataChange, store } from "../state.js";
import { $ } from "../ui.js";
export function initHome() {
    onMetadataChange(() => {
        if (!store.summary)
            return;
        $("home-total-countries").textContent = String(store.summary.total_countries);
        $("home-total-journals").textContent = String(store.summary.total_journals);
    });
    $("btn-go-add").addEventListener("click", () => navigate("/add"));
    $("btn-go-viz").addEventListener("click", () => navigate("/viz"));
    $("btn-focus-countries").addEventListener("click", () => navigate("/viz/countries"));
    $("btn-focus-journals").addEventListener("click", () => navigate("/viz/journals"));
}
