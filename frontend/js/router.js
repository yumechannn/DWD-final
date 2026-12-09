const routes = [];
let fallbackPath = "/home";
let onBeforeNavigate = null;
function compilePattern(path) {
    const paramNames = [];
    const regexStr = path.replace(/:([^/]+)/g, (_, name) => {
        paramNames.push(name);
        return "([^/]+)";
    });
    return {
        pattern: new RegExp(`^${regexStr}$`),
        paramNames,
    };
}
export function registerRoute(path, handler) {
    const { pattern, paramNames } = compilePattern(path);
    routes.push({ pattern, paramNames, handler });
}
function getCurrentPath() {
    const hash = window.location.hash;
    if (!hash || hash === "#" || hash === "#/") {
        return "";
    }
    return hash.startsWith("#") ? hash.slice(1) : hash;
}
export function navigate(path, replace = false) {
    const normalized = path.startsWith("/") ? path : `/${path}`;
    const targetHash = `#${normalized}`;
    if (window.location.hash === targetHash) {
        void resolveCurrentRoute();
        return;
    }
    if (replace) {
        window.history.replaceState(null, "", targetHash);
        void resolveCurrentRoute();
    }
    else {
        // 直接變更 hash 會自動寫入瀏覽器歷史紀錄並觸發 hashchange
        window.location.hash = targetHash;
    }
}
async function resolvePath(path) {
    for (const route of routes) {
        const match = path.match(route.pattern);
        if (match) {
            const params = {};
            route.paramNames.forEach((name, idx) => {
                params[name] = decodeURIComponent(match[idx + 1]);
            });
            await route.handler(params);
            return true;
        }
    }
    return false;
}
async function resolveCurrentRoute() {
    onBeforeNavigate?.();
    const currentPath = getCurrentPath();
    if (!currentPath) {
        window.history.replaceState(null, "", `#${fallbackPath}`);
        await resolvePath(fallbackPath);
        return;
    }
    const matched = await resolvePath(currentPath);
    if (!matched) {
        window.history.replaceState(null, "", `#${fallbackPath}`);
        await resolvePath(fallbackPath);
    }
}
export function startRouter(options) {
    if (options?.defaultPath)
        fallbackPath = options.defaultPath;
    onBeforeNavigate = options?.beforeEach ?? null;
    window.addEventListener("hashchange", () => {
        void resolveCurrentRoute();
    });
    void resolveCurrentRoute();
}
