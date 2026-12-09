import { navigate, registerRoute, startRouter } from "./router.js";
import { refreshMetadata } from "./state.js";
import { showToast, switchView } from "./ui.js";
import { initCountriesViz, openCountriesViz } from "./views/countriesViz.js";
import { includeJournalInMatrix, initEditor, openEditorList, openMatrixEditorByCode, } from "./views/editor.js";
import { initHome } from "./views/home.js";
import { initJournalsViz, openJournalsViz } from "./views/journalsViz.js";
import { closeAllModals, initModals, openAddYearModal, openNewCountryModal, } from "./views/modals.js";
const NAV_ROUTE_MAP = {
    home: "/home",
    "add-list": "/add",
    "viz-hub": "/viz",
};
function bindGlobalNav() {
    document.querySelectorAll("[data-nav]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const target = btn.dataset.nav ?? "home";
            navigate(NAV_ROUTE_MAP[target] ?? "/home");
        });
    });
}
function setupRoutes() {
    registerRoute("/home", () => switchView("home"));
    registerRoute("/add", () => openEditorList());
    registerRoute("/add/:code", async ({ code }) => {
        await openMatrixEditorByCode(code);
    });
    registerRoute("/viz", () => switchView("viz-hub"));
    registerRoute("/viz/countries", () => openCountriesViz());
    registerRoute("/viz/journals", () => openJournalsViz());
}
async function bootstrap() {
    initModals({
        onJournalCreated: (abbr) => includeJournalInMatrix(abbr),
    });
    initHome();
    initEditor({
        onOpenNewCountry: openNewCountryModal,
        onOpenAddYear: openAddYearModal,
    });
    initCountriesViz();
    initJournalsViz();
    bindGlobalNav();
    setupRoutes();
    try {
        await refreshMetadata();
    }
    catch (err) {
        showToast("Unable to connect to the Python backend. Please start backend/server.py first.");
        console.error(err);
    }
    startRouter({
        defaultPath: "/home",
        beforeEach: closeAllModals,
    });
}
void bootstrap();
