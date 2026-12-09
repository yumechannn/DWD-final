export const CHART_PALETTE = [
    "#2b7de9",
    "#e65245",
    "#2ca04c",
    "#f2a93b",
    "#8e5fd1",
    "#22a6b3",
    "#d96ba0",
    "#7f8c8d",
];
const lineChartStates = new WeakMap();
function prepareCanvas(canvas, responsiveWidth = false) {
    const ctx = canvas.getContext("2d");
    if (!ctx)
        return null;
    // 記錄初始邏輯寬高，避免多次重繪重複乘上 devicePixelRatio
    if (!canvas.dataset.baseWidth) {
        canvas.dataset.baseWidth = String(Number(canvas.getAttribute("width")) || canvas.width || 600);
        canvas.dataset.baseHeight = String(Number(canvas.getAttribute("height")) || canvas.height || 360);
    }
    const baseW = Number(canvas.dataset.baseWidth);
    const baseH = Number(canvas.dataset.baseHeight);
    let w = baseW;
    let h = baseH;
    if (responsiveWidth) {
        const parentW = canvas.parentElement?.clientWidth || 0;
        if (parentW > 200) {
            w = Math.floor(parentW);
            h = Math.round(Math.min(410, Math.max(320, w * 0.48)));
        }
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    return { ctx, w, h };
}
function getLinePointX(state, idx) {
    return state.years.length > 1
        ? state.pad.left + idx * state.xStep
        : state.pad.left + state.plotW / 2;
}
function renderLineFrame(state) {
    const { canvas, years, series, w, h, pad, plotW, plotH, yMax, yTicks, yStepVal, hoverIdx } = state;
    const ctx = canvas.getContext("2d");
    if (!ctx)
        return;
    const dpr = canvas.width / w;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    if (years.length === 0 || series.length === 0) {
        ctx.fillStyle = "#666";
        ctx.font = "15px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("No data available", w / 2, h / 2);
        return;
    }
    // Grid & Y labels
    ctx.strokeStyle = "#e6e4ee";
    ctx.lineWidth = 1;
    ctx.fillStyle = "#555";
    ctx.font = "12px 'Segoe UI', sans-serif";
    ctx.textAlign = "right";
    for (let i = 0; i <= yTicks; i++) {
        const val = i * yStepVal;
        const y = pad.top + plotH - (val / yMax) * plotH;
        ctx.beginPath();
        ctx.moveTo(pad.left, y);
        ctx.lineTo(w - pad.right, y);
        ctx.stroke();
        ctx.fillText(String(val), pad.left - 10, y + 4);
    }
    // Axes
    ctx.strokeStyle = "#555";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(pad.left, pad.top);
    ctx.lineTo(pad.left, pad.top + plotH);
    ctx.lineTo(w - pad.right, pad.top + plotH);
    ctx.stroke();
    // X labels（窄寬度時自動隔年顯示，避免重疊）
    const minLabelGap = 42;
    const stepStride = years.length > 1 ? Math.max(1, Math.ceil(minLabelGap / Math.max(state.xStep, 1))) : 1;
    ctx.fillStyle = "#444";
    ctx.font = "12px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    years.forEach((yr, idx) => {
        const isLast = idx === years.length - 1;
        if (idx % stepStride !== 0 && !isLast)
            return;
        if (isLast && idx % stepStride !== 0 && (years.length - 1) % stepStride < stepStride / 2) {
            return;
        }
        const x = getLinePointX(state, idx);
        ctx.fillText(String(yr), x, pad.top + plotH + 22);
    });
    // 懸停垂直輔助線
    if (hoverIdx >= 0 && hoverIdx < years.length) {
        const hx = getLinePointX(state, hoverIdx);
        ctx.save();
        ctx.strokeStyle = "rgba(41, 89, 163, 0.35)";
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(hx, pad.top);
        ctx.lineTo(hx, pad.top + plotH);
        ctx.stroke();
        ctx.restore();
    }
    // Lines & points
    series.forEach((s, sIdx) => {
        const color = CHART_PALETTE[sIdx % CHART_PALETTE.length];
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 2.6;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.beginPath();
        s.values.forEach((v, idx) => {
            const x = getLinePointX(state, idx);
            const y = pad.top + plotH - (v / yMax) * plotH;
            if (idx === 0)
                ctx.moveTo(x, y);
            else
                ctx.lineTo(x, y);
        });
        ctx.stroke();
        s.values.forEach((v, idx) => {
            const x = getLinePointX(state, idx);
            const y = pad.top + plotH - (v / yMax) * plotH;
            const isHovered = idx === hoverIdx;
            ctx.beginPath();
            ctx.arc(x, y, isHovered ? 6 : 4, 0, Math.PI * 2);
            ctx.fillStyle = color;
            ctx.fill();
            if (isHovered) {
                ctx.strokeStyle = "#ffffff";
                ctx.lineWidth = 2.2;
                ctx.stroke();
            }
        });
    });
    // Legend（自動換行）
    let lx = pad.left;
    let ly = 14;
    ctx.font = "13px 'Segoe UI', sans-serif";
    ctx.textAlign = "left";
    series.forEach((s, idx) => {
        const color = CHART_PALETTE[idx % CHART_PALETTE.length];
        const itemW = ctx.measureText(s.name).width + 32;
        if (lx + itemW > w - pad.right && lx > pad.left) {
            lx = pad.left;
            ly += 20;
        }
        ctx.fillStyle = color;
        ctx.fillRect(lx, ly - 1, 11, 11);
        ctx.fillStyle = "#222";
        ctx.fillText(s.name, lx + 16, ly + 9);
        lx += itemW;
    });
}
function bindLineChartHover(canvas) {
    canvas.addEventListener("mousemove", (e) => {
        const state = lineChartStates.get(canvas);
        const tooltip = canvas.parentElement?.querySelector(".chart-tooltip");
        if (!state || state.years.length === 0 || state.series.length === 0)
            return;
        const rect = canvas.getBoundingClientRect();
        if (rect.width === 0)
            return;
        const mx = ((e.clientX - rect.left) / rect.width) * state.w;
        const my = ((e.clientY - rect.top) / rect.height) * state.h;
        const inPlot = mx >= state.pad.left - 16 &&
            mx <= state.w - state.pad.right + 16 &&
            my >= state.pad.top - 10 &&
            my <= state.pad.top + state.plotH + 16;
        if (!inPlot) {
            if (state.hoverIdx !== -1) {
                state.hoverIdx = -1;
                renderLineFrame(state);
            }
            tooltip?.classList.add("hidden");
            return;
        }
        const idx = state.years.length === 1
            ? 0
            : Math.max(0, Math.min(state.years.length - 1, Math.round((mx - state.pad.left) / state.xStep)));
        if (state.hoverIdx !== idx) {
            state.hoverIdx = idx;
            renderLineFrame(state);
        }
        if (tooltip) {
            const year = state.years[idx];
            const rows = state.series
                .map((s, sIdx) => {
                const color = CHART_PALETTE[sIdx % CHART_PALETTE.length];
                const val = s.values[idx] ?? 0;
                return `<div class="chart-tooltip-row">
            <span class="chart-tooltip-name">
              <span class="chart-tooltip-dot" style="background:${color}"></span>
              <span>${s.name}</span>
            </span>
            <strong>${val.toLocaleString()}</strong>
          </div>`;
            })
                .join("");
            tooltip.innerHTML = `<div class="chart-tooltip-year">${year}</div>${rows}`;
            tooltip.classList.remove("hidden");
            const relX = e.clientX - rect.left;
            const relY = e.clientY - rect.top;
            const flipLeft = relX > rect.width * 0.65;
            tooltip.style.left = `${flipLeft ? relX - 14 : relX + 14}px`;
            tooltip.style.top = `${Math.max(8, relY - 14)}px`;
            tooltip.style.transform = flipLeft ? "translateX(-100%)" : "none";
        }
    });
    canvas.addEventListener("mouseleave", () => {
        const state = lineChartStates.get(canvas);
        const tooltip = canvas.parentElement?.querySelector(".chart-tooltip");
        tooltip?.classList.add("hidden");
        if (state && state.hoverIdx !== -1) {
            state.hoverIdx = -1;
            renderLineFrame(state);
        }
    });
}
export function drawLineChart(canvas, years, series) {
    const prep = prepareCanvas(canvas, true);
    if (!prep)
        return;
    const { ctx, w, h } = prep;
    // 先估算圖例會佔幾行，動態保留上方留白
    ctx.font = "13px 'Segoe UI', sans-serif";
    let lx = 54;
    let legendRows = 1;
    series.forEach((s) => {
        const itemW = ctx.measureText(s.name).width + 32;
        if (lx + itemW > w - 24 && lx > 54) {
            lx = 54;
            legendRows += 1;
        }
        lx += itemW;
    });
    const pad = { top: 24 + legendRows * 20, right: 24, bottom: 40, left: 52 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    const maxVal = Math.max(1, ...series.flatMap((s) => s.values));
    const yTicks = 5;
    const yStepVal = Math.ceil(maxVal / yTicks);
    const yMax = yStepVal * yTicks;
    const xStep = years.length > 1 ? plotW / (years.length - 1) : 0;
    const alreadyBound = lineChartStates.has(canvas);
    const state = {
        canvas,
        years,
        series,
        w,
        h,
        pad,
        plotW,
        plotH,
        yMax,
        yTicks,
        yStepVal,
        xStep,
        hoverIdx: -1,
    };
    lineChartStates.set(canvas, state);
    if (!alreadyBound) {
        bindLineChartHover(canvas);
    }
    canvas.parentElement?.querySelector(".chart-tooltip")?.classList.add("hidden");
    renderLineFrame(state);
}
export function drawPieChart(canvas, slices, options = {}) {
    const prep = prepareCanvas(canvas, false);
    if (!prep)
        return;
    const { ctx, w, h } = prep;
    const total = slices.reduce((sum, s) => sum + s.value, 0);
    if (total === 0) {
        ctx.fillStyle = "#666";
        ctx.font = "14px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("No data", w / 2, h / 2);
        return;
    }
    const showLegend = options.showLegend !== false;
    const donut = options.donut === true;
    const compact = showLegend && w <= 280;
    let radius;
    let cx;
    let cy;
    if (!showLegend) {
        radius = Math.min(w, h) * 0.44;
        cx = w / 2;
        cy = h / 2;
    }
    else {
        radius = compact ? Math.min(w, h) * 0.34 : Math.min(w * 0.32, h * 0.38);
        cx = compact ? w / 2 : w * 0.38;
        cy = compact ? h * 0.42 : h * 0.5;
    }
    let startAngle = -Math.PI / 2;
    slices.forEach((slice, idx) => {
        const angle = (slice.value / total) * Math.PI * 2;
        ctx.fillStyle = CHART_PALETTE[idx % CHART_PALETTE.length];
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, radius, startAngle, startAngle + angle);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.stroke();
        startAngle += angle;
    });
    if (donut) {
        const innerR = radius * 0.58;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#1f2a44";
        ctx.font = "700 20px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(total.toLocaleString(), cx, cy - 8);
        ctx.fillStyle = "#6d6a7c";
        ctx.font = "11px 'Segoe UI', sans-serif";
        ctx.fillText(options.centerLabel ?? "total", cx, cy + 12);
        ctx.textBaseline = "alphabetic";
    }
    if (!showLegend)
        return;
    // Legend（供 Focus On Journals 等保留內建圖例的頁面使用）
    ctx.font = compact ? "11px 'Segoe UI', sans-serif" : "13px 'Segoe UI', sans-serif";
    ctx.textAlign = "left";
    if (compact) {
        const cols = 2;
        slices.slice(0, 4).forEach((slice, idx) => {
            const col = idx % cols;
            const row = Math.floor(idx / cols);
            const x = 14 + col * (w / 2 - 8);
            const y = h - 38 + row * 18;
            ctx.fillStyle = CHART_PALETTE[idx % CHART_PALETTE.length];
            ctx.fillRect(x, y - 9, 10, 10);
            ctx.fillStyle = "#222";
            const pct = ((slice.value / total) * 100).toFixed(0);
            ctx.fillText(`${slice.label} ${pct}%`, x + 14, y);
        });
    }
    else {
        const legendX = cx + radius + 24;
        let legendY = cy - (slices.length * 24) / 2 + 12;
        slices.forEach((slice, idx) => {
            ctx.fillStyle = CHART_PALETTE[idx % CHART_PALETTE.length];
            ctx.fillRect(legendX, legendY - 10, 12, 12);
            ctx.fillStyle = "#222";
            const pct = ((slice.value / total) * 100).toFixed(1);
            ctx.fillText(`${slice.label} (${pct}%)`, legendX + 18, legendY);
            legendY += 24;
        });
    }
}
export function drawStackedBarChart(canvas, years, segments) {
    const prep = prepareCanvas(canvas, false);
    if (!prep)
        return;
    const { ctx, w, h } = prep;
    const pad = { top: 38, right: 16, bottom: 38, left: 46 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;
    if (years.length === 0 || segments.length === 0) {
        ctx.fillStyle = "#666";
        ctx.font = "14px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("No data", w / 2, h / 2);
        return;
    }
    const colTotals = years.map((_, i) => segments.reduce((sum, seg) => sum + (seg.values[i] || 0), 0));
    const maxVal = Math.max(1, ...colTotals);
    const yTicks = 4;
    const yStepVal = Math.ceil(maxVal / yTicks);
    const yMax = yStepVal * yTicks;
    // Grid & Y labels
    ctx.strokeStyle = "#e6e4eb";
    ctx.fillStyle = "#444";
    ctx.font = "11px 'Segoe UI', sans-serif";
    ctx.textAlign = "right";
    for (let i = 0; i <= yTicks; i++) {
        const val = i * yStepVal;
        const y = pad.top + plotH - (val / yMax) * plotH;
        ctx.beginPath();
        ctx.moveTo(pad.left, y);
        ctx.lineTo(w - pad.right, y);
        ctx.stroke();
        ctx.fillText(String(val), pad.left - 8, y + 4);
    }
    // Axes
    ctx.strokeStyle = "#333";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pad.left, pad.top);
    ctx.lineTo(pad.left, pad.top + plotH);
    ctx.lineTo(w - pad.right, pad.top + plotH);
    ctx.stroke();
    // Stacked bars
    const slotW = plotW / years.length;
    const barW = Math.min(36, slotW * 0.58);
    years.forEach((yr, yIdx) => {
        const x = pad.left + yIdx * slotW + (slotW - barW) / 2;
        let currentBottom = pad.top + plotH;
        segments.forEach((seg, sIdx) => {
            const val = seg.values[yIdx] || 0;
            if (val <= 0)
                return;
            const barH = (val / yMax) * plotH;
            ctx.fillStyle = CHART_PALETTE[sIdx % CHART_PALETTE.length];
            ctx.fillRect(x, currentBottom - barH, barW, barH);
            currentBottom -= barH;
        });
        ctx.fillStyle = "#333";
        ctx.textAlign = "center";
        ctx.fillText(String(yr), x + barW / 2, pad.top + plotH + 18);
    });
    // Legend
    let lx = pad.left;
    ctx.font = "11px 'Segoe UI', sans-serif";
    ctx.textAlign = "left";
    segments.forEach((seg, idx) => {
        ctx.fillStyle = CHART_PALETTE[idx % CHART_PALETTE.length];
        ctx.fillRect(lx, 10, 10, 10);
        ctx.fillStyle = "#222";
        ctx.fillText(seg.label, lx + 14, 19);
        lx += ctx.measureText(seg.label).width + 26;
    });
}
