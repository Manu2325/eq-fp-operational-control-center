let currentSection = 'daily';
let activeDirectory = new Set();
let autoRefreshTimer = null;
const REFRESH_INTERVAL_MS = 15 * 60 * 1000; // Auto-refresco cada 15 minutos

// ==========================================
// GESTIÓN DE TEMAS PERSONALIZADOS (PERSISTENTE)
// ==========================================
const THEMES = {
    amber:   { color: '#f59e0b', lightColor: '#d97706', hover: '#fbbf24', soft: 'rgba(245, 158, 11, 0.14)' },
    cyan:    { color: '#06b6d4', lightColor: '#0284c7', hover: '#22d3ee', soft: 'rgba(6, 182, 212, 0.14)' },
    emerald: { color: '#10b981', lightColor: '#059669', hover: '#34d399', soft: 'rgba(16, 185, 129, 0.14)' },
    violet:  { color: '#8b5cf6', lightColor: '#7c3aed', hover: '#a78bfa', soft: 'rgba(139, 92, 246, 0.14)' },
    rose:    { color: '#f43f5e', lightColor: '#e11d48', hover: '#fb7185', soft: 'rgba(244, 63, 94, 0.14)' }
};

const BG_MODES = {
    midnight: { icon: '🌙', label: 'Midnight Dark', isLight: false },
    carbon:   { icon: '🖤', label: 'Carbon Black',  isLight: false },
    navy:     { icon: '🌊', label: 'Deep Navy',     isLight: false },
    daylight: { icon: '☀️', label: 'Daylight Pure (Blanco)', isLight: true },
    sand:     { icon: '🍦', label: 'Warm Sand (Crema)',      isLight: true }
};

function applySavedTheme() {
    const savedAccent = localStorage.getItem('eqfp_theme_accent') || 'amber';
    const savedBg = localStorage.getItem('eqfp_theme_bg') || 'midnight';
    applyBgMode(savedBg, false);
    setAgentTheme(savedAccent, false);
}

function setAgentTheme(themeKey, refreshNav = true) {
    const t = THEMES[themeKey] || THEMES.amber;
    const currentBg = localStorage.getItem('eqfp_theme_bg') || 'midnight';
    const isLight = BG_MODES[currentBg]?.isLight || false;

    document.documentElement.style.setProperty('--accent-color', isLight ? t.lightColor : t.color);
    document.documentElement.style.setProperty('--accent-hover', t.hover);
    document.documentElement.style.setProperty('--accent-soft', t.soft);
    localStorage.setItem('eqfp_theme_accent', themeKey);

    if (refreshNav) {
        updateActiveTabStyles(currentSection);
    }
}

function toggleBgMode() {
    const keys = Object.keys(BG_MODES);
    const current = localStorage.getItem('eqfp_theme_bg') || 'midnight';
    const nextIdx = (keys.indexOf(current) + 1) % keys.length;
    const nextKey = keys[nextIdx];
    localStorage.setItem('eqfp_theme_bg', nextKey);
    applyBgMode(nextKey, true);
}

function applyBgMode(modeKey, reApplyAccent = true) {
    const htmlEl = document.documentElement;
    const btn = document.getElementById('bg-mode-btn');
    const mode = BG_MODES[modeKey] || BG_MODES.midnight;

    htmlEl.classList.remove('theme-daylight', 'theme-sand', 'is-light-mode');
    htmlEl.style.removeProperty('--bg-main');
    htmlEl.style.removeProperty('--bg-panel');
    htmlEl.style.removeProperty('--bg-sub');
    htmlEl.style.removeProperty('--text-main');
    htmlEl.style.removeProperty('--text-muted');
    htmlEl.style.removeProperty('--border-color');
    htmlEl.style.removeProperty('--table-head-bg');
    htmlEl.style.removeProperty('--table-head-text');
    htmlEl.style.removeProperty('--table-hover');
    htmlEl.style.removeProperty('--total-row-bg');
    htmlEl.style.removeProperty('--scroll-track');

    if (modeKey === 'daylight') {
        htmlEl.classList.add('theme-daylight', 'is-light-mode');
        if (btn) {
            btn.className = "text-xs font-bold px-2.5 py-0.5 rounded-lg bg-sky-100 text-sky-800 border border-sky-300 hover:scale-110 transition-all shadow-sm flex items-center gap-1";
        }
    } else if (modeKey === 'sand') {
        htmlEl.classList.add('theme-sand', 'is-light-mode');
        if (btn) {
            btn.className = "text-xs font-bold px-2.5 py-0.5 rounded-lg bg-amber-100 text-amber-900 border border-amber-300 hover:scale-110 transition-all shadow-sm flex items-center gap-1";
        }
    } else {
        if (modeKey === 'carbon') {
            htmlEl.style.setProperty('--bg-main', '#09090b');
            htmlEl.style.setProperty('--bg-panel', '#18181b');
            htmlEl.style.setProperty('--bg-sub', '#09090b');
        } else if (modeKey === 'navy') {
            htmlEl.style.setProperty('--bg-main', '#071326');
            htmlEl.style.setProperty('--bg-panel', '#0b1c38');
            htmlEl.style.setProperty('--bg-sub', '#071326');
        }

        if (btn) {
            btn.className = "text-xs font-bold px-2.5 py-0.5 rounded-lg bg-slate-800 text-white hover:scale-110 transition-all shadow-sm flex items-center gap-1";
        }
    }

    if (btn) {
        btn.textContent = mode.icon;
        btn.title = `Fondo actual: ${mode.label} (Clic para cambiar)`;
    }

    if (reApplyAccent) {
        const currentAccent = localStorage.getItem('eqfp_theme_accent') || 'amber';
        setAgentTheme(currentAccent, true);
    }
}

// ==========================================
// INICIALIZACIÓN
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    applySavedTheme();
    initDashboard();
    startAutoRefresh();
});

async function initDashboard() {
    await loadDirectoryData();
    switchSection('daily');
}

function startAutoRefresh() {
    if (autoRefreshTimer) clearInterval(autoRefreshTimer);
    autoRefreshTimer = setInterval(() => {
        console.log(`[Auto-Refresh TV] Actualizando métricas automáticamente (${new Date().toLocaleTimeString()})...`);
        refreshCurrentView();
    }, REFRESH_INTERVAL_MS);
}

function cleanId(id) {
    return (id || '').toString().trim();
}

async function loadDirectoryData() {
    try {
        const masterId = cleanId(CONFIG.MASTER_SPREADSHEET_ID);
        const apiKey = cleanId(CONFIG.API_KEY);
        const url = `https://sheets.googleapis.com/v4/spreadsheets/${masterId}/values/${encodeURIComponent('Directory')}!A2:A100?key=${apiKey}`;
        
        const res = await fetch(url);
        if (!res.ok) return;

        const json = await res.json();
        if (json.values) {
            activeDirectory.clear();
            json.values.forEach(row => {
                if (row[0] && row[0].toString().trim() !== '') {
                    activeDirectory.add(row[0].toString().trim().toUpperCase());
                }
            });
        }
    } catch (err) {
        console.warn('Error al cargar Directory:', err);
    }
}

function updateActiveTabStyles(section) {
    const tabs = ['daily', 'weekly', 'mtd', 'productivity', 'commissions', 'call-review', 'call-summary', 'adherence', 'directory', 'links'];
    tabs.forEach(t => {
        const btn = document.getElementById(`tab-${t}`);
        if (btn) {
            if (t === section) {
                btn.className = "px-4 py-2 text-xs font-bold theme-soft-bg theme-text border-b-2 theme-border rounded-t-lg transition-all";
            } else {
                btn.className = "px-4 py-2 text-xs font-medium theme-muted hover:opacity-75 rounded-t-lg transition-all";
            }
        }
    });
}

async function switchSection(section) {
    currentSection = section;
    updateActiveTabStyles(section);

    if (['daily', 'weekly', 'mtd'].includes(section)) {
        await loadPeriodData(section);
    } else {
        await loadMasterSheetTab(section);
    }
}

async function loadPeriodData(period) {
    const container = document.getElementById('sheet-view-container');
    const loading = document.getElementById('loading');
    
    if (container) container.innerHTML = '';
    if (loading) loading.classList.remove('hidden');

    try {
        const results = [];
        let totalActiveAgents = 0;

        for (let i = 0; i < CONFIG.SERVICES.length; i++) {
            const service = CONFIG.SERVICES[i];
            const { rows: rawRows, sheetTitle } = await fetchServiceTab(service.spreadsheetId, period);
            const filteredRows = filterActiveAgents(rawRows);

            if (i === 0 && filteredRows) {
                totalActiveAgents = countAgents(filteredRows);
            }

            if (filteredRows && filteredRows.length > 0) {
                results.push({
                    name: service.name,
                    sheetTitle: sheetTitle ? ` — [${sheetTitle}]` : '',
                    rows: filteredRows
                });
            }
        }

        if (results.length === 0) {
            container.innerHTML = `<div class="p-8 theme-panel border rounded-2xl theme-muted text-center text-xs">No hay registros disponibles para la sección seleccionada.</div>`;
        } else {
            renderConsolidatedView(results, totalActiveAgents);
        }
    } catch (err) {
        if (container) {
            container.innerHTML = `<div class="bg-rose-950/40 border border-rose-800/50 text-rose-300 p-4 rounded-xl text-xs">Error: ${err.message}</div>`;
        }
    } finally {
        if (loading) loading.classList.add('hidden');
    }
}

async function fetchServiceTab(spreadsheetId, period) {
    const id = cleanId(spreadsheetId);
    const apiKey = cleanId(CONFIG.API_KEY);

    try {
        const metadataUrl = `https://sheets.googleapis.com/v4/spreadsheets/${id}?fields=sheets.properties&key=${apiKey}`;
        const metaRes = await fetch(metadataUrl);

        if (!metaRes.ok) return { rows: [], sheetTitle: '' };

        const metaData = await metaRes.json();
        if (!metaData.sheets || metaData.sheets.length === 0) return { rows: [], sheetTitle: '' };

        const visibleSheets = metaData.sheets.filter(s => !s.properties.hidden);
        if (visibleSheets.length === 0) return { rows: [], sheetTitle: '' };

        let targetTitle = '';

        if (period === 'daily') {
            targetTitle = visibleSheets[visibleSheets.length - 1].properties.title;
        } else if (period === 'weekly') {
            const idx = Math.min(3, visibleSheets.length - 1);
            targetTitle = visibleSheets[idx].properties.title;
        } else if (period === 'mtd') {
            const idx = Math.min(1, visibleSheets.length - 1);
            targetTitle = visibleSheets[idx].properties.title;
        }

        const dataUrl = `https://sheets.googleapis.com/v4/spreadsheets/${id}/values/'${encodeURIComponent(targetTitle)}'!A1:AK37?key=${apiKey}`;
        const dataRes = await fetch(dataUrl);

        if (!dataRes.ok) return { rows: [], sheetTitle: targetTitle };

        const dataJson = await dataRes.json();
        return {
            rows: dataJson.values || [],
            sheetTitle: targetTitle
        };
    } catch (e) {
        console.error('Error en fetchServiceTab:', e);
        return { rows: [], sheetTitle: '' };
    }
}

function filterActiveAgents(rows) {
    if (!rows || rows.length === 0) return [];
    return rows.slice(0, 37);
}

function countAgents(rows) {
    if (!rows || rows.length <= 1) return 0;
    let count = 0;
    for (let i = 1; i < rows.length; i++) {
        const name = (rows[i][0] || '').toString().trim();
        if (name && !name.toLowerCase().includes('total') && !name.toLowerCase().includes('grand total')) count++;
    }
    return count;
}

function renderConsolidatedView(campaignsData, totalAgents) {
    const kpiEl = document.getElementById('kpi-total-agents');
    if (kpiEl) kpiEl.textContent = totalAgents;

    const container = document.getElementById('sheet-view-container');
    if (!container) return;
    container.innerHTML = '';

    campaignsData.forEach(c => {
        if (!c.rows || c.rows.length === 0) return;

        const tableCard = document.createElement('div');
        tableCard.className = "theme-panel rounded-2xl border shadow-xl overflow-hidden";

        const headerRow = c.rows[0] || [];
        const bodyRows = c.rows.slice(1);
        const headerTitle = c.name + (c.sheetTitle || '');

        let headerThs = '';
        for (let j = 0; j < headerRow.length; j++) {
            const colVal = (headerRow[j] !== undefined && headerRow[j] !== null) ? headerRow[j].toString().trim() : '';
            headerThs += '<th class="p-3 border-r border-slate-800/60 text-center whitespace-nowrap">' + (colVal !== '' ? colVal : '') + '</th>';
        }

        let tableHtml = `
            <div class="card-header-bar bg-slate-950/60 border-b border-slate-800 px-6 py-3 flex justify-between items-center">
                <div class="flex items-center gap-2">
                    <div class="w-2 h-2 rounded-full theme-bg"></div>
                    <span class="text-xs font-bold theme-text uppercase tracking-widest">${headerTitle}</span>
                </div>
            </div>
            <div class="custom-scroll overflow-x-auto">
                <table class="w-full text-xs text-left border-collapse">
                    <thead class="bg-slate-950/80 text-slate-400 font-semibold border-b border-slate-800 uppercase tracking-wider text-[11px]">
                        <tr>${headerThs}</tr>
                    </thead>
                    <tbody class="divide-y divide-slate-800/40">
        `;

        bodyRows.forEach(row => {
            const firstCell = (row[0] || '').toString().toLowerCase();
            const isTotal = firstCell.includes('total') || firstCell.includes('grand total');
            const rowClass = isTotal ? 'total-row-custom font-bold bg-slate-800/70 theme-text border-t-2 border-slate-700' : 'hover:bg-slate-800/30 transition-colors';

            tableHtml += `<tr class="${rowClass}">`;
            
            for (let k = 0; k < headerRow.length; k++) {
                const cellVal = row[k] !== undefined ? row[k] : '';
                const alignClass = k === 0 ? 'text-left font-semibold' : 'text-right';
                const conditionalStyle = isTotal ? '' : getConditionalFormatting(cellVal, k, headerRow, c.name);
                
                tableHtml += `<td class="p-3 border-r border-slate-800/40 ${alignClass}" style="${conditionalStyle}">${cellVal}</td>`;
            }
            
            tableHtml += `</tr>`;
        });

        tableHtml += `
                    </tbody>
                </table>
            </div>
        `;

        tableCard.innerHTML = tableHtml;
        container.appendChild(tableCard);
    });
}

function getConditionalFormatting(val, colIdx, headerRow, campaignName = '') {
    if (!val || colIdx === 0) return '';

    const colName = (headerRow[colIdx] || '').toString().toUpperCase();
    const cleanVal = parseFloat(val.toString().replace(/[%\$,]/g, '').trim());

    if (isNaN(cleanVal)) return '';

    // CONVERSION RATE %
    if (colName.includes('CONVERSION') || colName.includes('CONVERSION RATE') || colName.includes('CONV %')) {
        const campaignUpper = campaignName.toUpperCase();
        const isEQ = campaignUpper.includes('CRC_QC') && !campaignUpper.includes('CRCC');

        if (isEQ) {
            if (cleanVal >= 60) {
                return 'background-color: rgba(16, 185, 129, 0.18); color: #34d399; font-weight: 700;';
            } else if (cleanVal >= 30) {
                return 'background-color: rgba(245, 158, 11, 0.18); color: #fbbf24; font-weight: 700;';
            } else {
                return 'background-color: rgba(239, 68, 68, 0.18); color: #f87171; font-weight: 700;';
            }
        } else {
            if (cleanVal >= 40) {
                return 'background-color: rgba(16, 185, 129, 0.18); color: #34d399; font-weight: 700;';
            } else if (cleanVal >= 20) {
                return 'background-color: rgba(245, 158, 11, 0.18); color: #fbbf24; font-weight: 700;';
            } else {
                return 'background-color: rgba(239, 68, 68, 0.18); color: #f87171; font-weight: 700;';
            }
        }
    }

    if (colName.includes('PRODUCTIVITY')) {
        if (cleanVal >= 70) {
            return 'background-color: rgba(16, 185, 129, 0.18); color: #34d399; font-weight: 700;';
        } else if (cleanVal >= 50) {
            return 'background-color: rgba(245, 158, 11, 0.18); color: #fbbf24; font-weight: 700;';
        } else {
            return 'background-color: rgba(239, 68, 68, 0.18); color: #f87171; font-weight: 700;';
        }
    }

    if (colName.includes('RPC RATE')) {
        if (cleanVal > 30) {
            return 'background-color: rgba(16, 185, 129, 0.18); color: #34d399; font-weight: 700;';
        } else if (cleanVal >= 20) {
            return 'background-color: rgba(245, 158, 11, 0.18); color: #fbbf24; font-weight: 700;';
        } else {
            return 'background-color: rgba(239, 68, 68, 0.18); color: #f87171; font-weight: 700;';
        }
    }

    if (colName.includes('WRAP')) {
        if (cleanVal <= 25) {
            return 'background-color: rgba(16, 185, 129, 0.18); color: #34d399; font-weight: 700;';
        } else if (cleanVal <= 35) {
            return 'background-color: rgba(245, 158, 11, 0.18); color: #fbbf24; font-weight: 700;';
        } else {
            return 'background-color: rgba(239, 68, 68, 0.18); color: #f87171; font-weight: 700;';
        }
    }

    if (colName.includes('PROMISES') || colName.includes('PPH')) {
        const campaignUpper = campaignName.toUpperCase();
        const isCRC = campaignUpper.includes('CRC_QC') && !campaignUpper.includes('CRCC');

        if (isCRC) {
            if (cleanVal >= 5.0) {
                return 'background-color: rgba(16, 185, 129, 0.18); color: #34d399; font-weight: 700;';
            } else if (cleanVal >= 3.0) {
                return 'background-color: rgba(245, 158, 11, 0.18); color: #fbbf24; font-weight: 700;';
            } else {
                return 'background-color: rgba(239, 68, 68, 0.18); color: #f87171; font-weight: 700;';
            }
        } else {
            if (cleanVal >= 2.0) {
                return 'background-color: rgba(16, 185, 129, 0.18); color: #34d399; font-weight: 700;';
            } else if (cleanVal >= 1.0) {
                return 'background-color: rgba(245, 158, 11, 0.18); color: #fbbf24; font-weight: 700;';
            } else {
                return 'background-color: rgba(239, 68, 68, 0.18); color: #f87171; font-weight: 700;';
            }
        }
    }

    return '';
}

// ==========================================
// FORMATEO DE NOTAS DE AUDITORÍA (ESTILO GOOGLE SHEET)
// ==========================================
function formatAuditNoteHtml(rawText, isLight) {
    if (!rawText) return '';

    // Escapar HTML básico manteniendo saltos de línea originales del Sheet
    let escaped = rawText
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

    // Limpiar enlaces markdown [texto](url) para que se vean limpios y clicables
    escaped = escaped.replace(/\[([^\]]+)\]\((https?:\/\/[^\)]+)\)/g, '<a href="$2" target="_blank" class="text-sky-400 underline hover:text-sky-300 font-medium">$1</a>');

    const lines = escaped.split(/\r?\n/);

    const formattedLines = lines.map(line => {
        const trimmed = line.trim();
        if (!trimmed) return '<div class="h-2"></div>';

        // Títulos principales de sección dentro de la nota (ej. Key Strengths, Critical Failures & Coaching Opportunities)
        if (/^(Key Strengths|Critical Failures.*|Coaching Opportunities.*)$/i.test(trimmed)) {
            const badgeColor = /Critical Failures/i.test(trimmed)
                ? (isLight ? 'bg-rose-100 text-rose-800 border-rose-300' : 'bg-rose-500/15 text-rose-300 border-rose-500/30')
                : (/Coaching/i.test(trimmed)
                    ? (isLight ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-amber-500/15 text-amber-300 border-amber-500/30')
                    : (isLight ? 'bg-emerald-100 text-emerald-800 border-emerald-300' : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'));

            return `<div class="mt-2.5 mb-1.5 text-center"><span class="inline-block px-3 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider border ${badgeColor}">${trimmed}</span></div>`;
        }

        // Subtítulos antes de dos puntos (ej. "100% Authentication & Callback Consent: ...")
        const colonIdx = trimmed.indexOf(':');
        if (colonIdx > 0 && colonIdx < 75 && !trimmed.startsWith('http')) {
            const heading = trimmed.substring(0, colonIdx + 1);
            const rest = trimmed.substring(colonIdx + 1);
            const titleColor = isLight ? 'text-slate-900 font-bold' : 'text-white font-bold';
            return `<p class="mb-2 leading-relaxed"><span class="${titleColor}">${heading}</span>${rest}</p>`;
        }

        return `<p class="mb-2 leading-relaxed">${trimmed}</p>`;
    });

    return `<div class="text-xs leading-relaxed space-y-0.5">${formattedLines.join('')}</div>`;
}

// ==========================================
// FILTROS LOCALES EN CALL AUDIT REVIEW (LOCALSTORAGE POR AGENTE)
// ==========================================
function getCallReviewFilters() {
    try {
        return JSON.parse(localStorage.getItem('eqfp_call_review_filters')) || {
            agent: '',
            service: '',
            date: ''
        };
    } catch (e) {
        return { agent: '', service: '', date: '' };
    }
}

function saveCallReviewFilters(filters) {
    localStorage.setItem('eqfp_call_review_filters', JSON.stringify(filters));
}

function applyCallReviewFilters() {
    const agentVal = (document.getElementById('filter-cr-agent')?.value || '').trim().toUpperCase();
    const serviceVal = (document.getElementById('filter-cr-service')?.value || '').trim().toUpperCase();
    const dateVal = (document.getElementById('filter-cr-date')?.value || '').trim();

    saveCallReviewFilters({ agent: agentVal, service: serviceVal, date: dateVal });

    const rows = document.querySelectorAll('#call-review-tbody tr[data-filterable="true"]');
    let visibleCount = 0;

    rows.forEach(tr => {
        const rowAgent = (tr.getAttribute('data-agent') || '').toUpperCase();
        const rowService = (tr.getAttribute('data-service') || '').toUpperCase();
        const rowDate = (tr.getAttribute('data-date') || '').trim();

        const matchAgent = !agentVal || rowAgent === agentVal;
        const matchService = !serviceVal || rowService === serviceVal;
        const matchDate = !dateVal || rowDate === dateVal;

        if (matchAgent && matchService && matchDate) {
            tr.classList.remove('hidden');
            visibleCount++;
        } else {
            tr.classList.add('hidden');
        }
    });

    const counterEl = document.getElementById('cr-visible-count');
    if (counterEl) {
        counterEl.textContent = `${visibleCount} registro${visibleCount === 1 ? '' : 's'}`;
    }
}

function clearCallReviewFilters() {
    saveCallReviewFilters({ agent: '', service: '', date: '' });
    const agentSel = document.getElementById('filter-cr-agent');
    const serviceSel = document.getElementById('filter-cr-service');
    const dateSel = document.getElementById('filter-cr-date');

    if (agentSel) agentSel.value = '';
    if (serviceSel) serviceSel.value = '';
    if (dateSel) dateSel.value = '';

    applyCallReviewFilters();
}

// ==========================================
// CARGA DE PESTAÑAS DEL LIBRO MAESTRO (INCLUYE LINKS EQ&FP Y FILTROS)
// ==========================================
async function loadMasterSheetTab(sectionKey) {
    const tabMap = {
        'productivity': 'Productivity',
        'commissions': 'Commissions',
        'call-review': 'Call audit Review',
        'call-summary': 'Call Audit Summary',
        'adherence': 'Adherence/AW Call Avoidance',
        'directory': 'Directory',
        'links': 'Links EQ&FP'
    };

    const targetKeyword = tabMap[sectionKey];
    if (!targetKeyword) return;

    const container = document.getElementById('sheet-view-container');
    const loading = document.getElementById('loading');
    
    if (container) container.innerHTML = '';
    if (loading) loading.classList.remove('hidden');

    try {
        const masterId = cleanId(CONFIG.MASTER_SPREADSHEET_ID);
        const apiKey = cleanId(CONFIG.API_KEY);

        const metaUrl = `https://sheets.googleapis.com/v4/spreadsheets/${masterId}?fields=sheets.properties.title&key=${apiKey}`;
        const metaRes = await fetch(metaUrl);
        if (!metaRes.ok) throw new Error(`Status ${metaRes.status}: Error al conectar con la Hoja Maestra.`);

        const metaData = await metaRes.json();
        const allSheetTitles = (metaData.sheets || []).map(s => s.properties.title);

        let targetTabName = allSheetTitles.find(title => 
            title.toLowerCase().trim() === targetKeyword.toLowerCase().trim()
        );

        if (!targetTabName && sectionKey === 'commissions') {
            targetTabName = allSheetTitles.find(title => title.toLowerCase().includes('commissions'));
        }

        if (!targetTabName && sectionKey === 'links') {
            targetTabName = allSheetTitles.find(title => title.toLowerCase().includes('links'));
        }

        if (!targetTabName) {
            throw new Error(`No se encontró ninguna pestaña que coincida con "${targetKeyword}" en el Libro Maestro.`);
        }

        const rangeSpec = (sectionKey === 'productivity') ? 'A1:AK38' : 'A1:AK1000';

        const url = `https://sheets.googleapis.com/v4/spreadsheets/${masterId}?ranges=${encodeURIComponent(targetTabName)}!${rangeSpec}&includeGridData=true&key=${apiKey}`;
        
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Status ${res.status}: Revisa que la pestaña "${targetTabName}" esté accesible.`);
        
        const json = await res.json();
        const gridData = json.sheets?.[0]?.data?.[0];
        const rowData = gridData?.rowData || [];
        const rowMetadata = gridData?.rowMetadata || [];

        if (rowData.length === 0) {
            container.innerHTML = `<div class="p-8 theme-panel border rounded-2xl theme-muted text-center text-xs">Sin información disponible en "${targetTabName}".</div>`;
            return;
        }

        renderMasterTableWithStyles(targetTabName, rowData, rowMetadata);
    } catch (err) {
        if (container) {
            container.innerHTML = `<div class="bg-rose-950/40 border border-rose-800/50 text-rose-300 p-4 rounded-xl text-xs">Error al cargar la pestaña: ${err.message}</div>`;
        }
    } finally {
        if (loading) loading.classList.add('hidden');
    }
}

function renderMasterTableWithStyles(title, rowData, rowMetadata = []) {
    const container = document.getElementById('sheet-view-container');
    if (!container) return;

    const isCommissions = title.toLowerCase().includes('commissions');
    const isLinksTab = title.toLowerCase().includes('links');
    const isCallReview = title.toLowerCase().includes('call audit review');
    const tableLayoutClass = isCommissions ? 'table-fixed w-full' : 'w-full';
    const textSize = isCommissions ? 'text-[10px]' : 'text-xs';
    const cellPadding = isCommissions ? 'px-1 py-1.5' : (isCallReview ? 'px-3 py-2.5' : 'p-3.5');
    const isLight = document.documentElement.classList.contains('is-light-mode');

    const now = new Date();
    const currentMonth = now.getMonth() + 1;
    const currentYear = now.getFullYear();

    const uniqueAgents = new Set();
    const uniqueServices = new Set();
    const uniqueDates = new Set();

    const tableCard = document.createElement('div');
    tableCard.className = "theme-panel rounded-2xl border shadow-2xl overflow-hidden flex flex-col";

    let rowsHtml = '';
    let visibleRowCounter = 0;

    rowData.forEach((row, rowIndex) => {
        const meta = rowMetadata[rowIndex] || {};

        if (meta.hiddenByFilter || meta.hiddenDimension) {
            return;
        }

        const cells = row.values || [];
        if (cells.length === 0 || cells.every(c => !c.formattedValue || c.formattedValue.toString().trim() === '')) {
            return;
        }

        const isHeader = visibleRowCounter === 0;

        const rowAgentVal = (cells[1]?.formattedValue || '').toString().trim();   // Columna B = AGENT
        const rowServiceVal = (cells[2]?.formattedValue || '').toString().trim(); // Columna C = SERVICE
        const rowDateVal = (cells[6]?.formattedValue || '').toString().trim();    // Columna G = DATE

        if (!isHeader && isCallReview) {
            if (rowDateVal && rowDateVal.includes('/')) {
                const parts = rowDateVal.split('/');
                if (parts.length === 3) {
                    const rowMonth = parseInt(parts[0], 10);
                    const rowYear = parseInt(parts[2], 10);
                    if (!isNaN(rowMonth) && !isNaN(rowYear)) {
                        if (rowYear < currentYear || (rowYear === currentYear && rowMonth < currentMonth)) {
                            return;
                        }
                    }
                }
            }

            if (rowAgentVal) uniqueAgents.add(rowAgentVal);
            if (rowServiceVal) uniqueServices.add(rowServiceVal);
            if (rowDateVal) uniqueDates.add(rowDateVal);
        }

        visibleRowCounter++;

        const tag = isHeader ? 'th' : 'td';
        const rowClass = isHeader
            ? 'bg-slate-950/95 font-bold border-b border-slate-800 uppercase tracking-wider sticky top-0 z-20'
            : 'hover:bg-slate-800/40 transition-colors';

        const filterAttrs = (!isHeader && isCallReview)
            ? `data-filterable="true" data-agent="${rowAgentVal.replace(/"/g, '&quot;')}" data-service="${rowServiceVal.replace(/"/g, '&quot;')}" data-date="${rowDateVal.replace(/"/g, '&quot;')}"`
            : '';

        rowsHtml += `<tr class="${rowClass}" ${filterAttrs}>`;

        cells.forEach((cell, colIdx) => {
            const val = (cell.formattedValue !== undefined ? cell.formattedValue : '').trim();
            const headerLabel = (rowData[0]?.values?.[colIdx]?.formattedValue || '').toUpperCase().trim();
            const fmt = cell.effectiveFormat || {};

            const bgRgb = fmt.backgroundColor || {};
            const r = Math.round((bgRgb.red || 0) * 255);
            const g = Math.round((bgRgb.green || 0) * 255);
            const b = Math.round((bgRgb.blue || 0) * 255);

            const hasCustomBg = bgRgb.red !== undefined || bgRgb.green !== undefined || bgRgb.blue !== undefined;
            const isPureWhite = r > 240 && g > 240 && b > 240;

            let styleAttr = '';
            let wrapClass = '';
            let alignClass = isCallReview ? 'align-top' : 'align-middle';

            if (isCommissions) {
                wrapClass = 'whitespace-normal break-words text-center leading-tight';
            } else if (isLinksTab) {
                wrapClass = colIdx === 2 ? 'whitespace-normal min-w-[260px]' : 'whitespace-nowrap';
            } else if (isCallReview) {
                // Ajuste compacto y ordenado de anchos para Call Audit Review
                if (headerLabel === 'NOTE' || colIdx === 8) {
                    wrapClass = 'whitespace-normal min-w-[460px] max-w-[540px] text-left';
                } else if (colIdx >= 9) {
                    // Columnas numéricas de puntuación (Tone, Top-Down, Make an Offer, etc.)
                    wrapClass = isHeader
                        ? 'whitespace-normal leading-tight text-center min-w-[105px] max-w-[120px] text-[10px]'
                        : 'whitespace-nowrap text-center font-bold min-w-[105px] max-w-[120px]';
                } else if (colIdx === 0 || headerLabel === 'FORM' || headerLabel === 'COMPLIANCE') {
                    wrapClass = 'whitespace-nowrap text-center min-w-[85px]';
                } else if (headerLabel === 'SERVICE' || headerLabel === 'ACCOUNT #' || headerLabel === 'DATE') {
                    wrapClass = 'whitespace-nowrap text-center min-w-[105px]';
                } else if (headerLabel === 'PHONE #') {
                    wrapClass = 'whitespace-nowrap text-center min-w-[125px]';
                } else {
                    // AGENT y CLIENT NAME
                    wrapClass = 'whitespace-nowrap text-left min-w-[155px]';
                }
            } else {
                const isNoteCol = val.length > 50 || headerLabel.includes('NOTE');
                wrapClass = isNoteCol ? 'whitespace-normal break-words max-w-md min-w-[280px]' : 'whitespace-nowrap min-w-[120px]';
            }

            if (hasCustomBg && !isPureWhite) {
                styleAttr += `background-color: rgb(${r}, ${g}, ${b}); `;
                const brightness = (r * 299 + g * 587 + b * 114) / 1000;
                styleAttr += brightness > 128 ? 'color: #0f172a; font-weight: 600; ' : 'color: #ffffff; font-weight: 600; ';
            } else {
                styleAttr += isLight ? 'color: #0f172a; ' : 'color: #f8fafc; ';
            }

            if (fmt.textFormat?.bold) {
                styleAttr += 'font-weight: 700; ';
            }

            let content = val;
            const rawUrl = cell.hyperlink || (val.startsWith('http://') || val.startsWith('https://') ? val : '');

            if (!isHeader && isCallReview && (headerLabel === 'NOTE' || colIdx === 8)) {
                content = formatAuditNoteHtml(val, isLight);
            } else if (!isHeader && isCallReview && headerLabel === 'COMPLIANCE') {
                const upper = val.toUpperCase();
                if (upper === 'PASS') {
                    content = `<span class="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-600 text-white shadow-sm">PASS</span>`;
                } else if (upper === 'FAIL') {
                    content = `<span class="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-600 text-white shadow-sm">FAIL</span>`;
                }
            } else if (!isHeader && isCallReview && headerLabel === 'FORM') {
                const upper = val.toUpperCase();
                if (upper === 'YES') {
                    content = `<span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/40">YES</span>`;
                } else if (upper === 'NO') {
                    content = `<span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/40">NO</span>`;
                }
            } else if (!isHeader && rawUrl) {
                if (isLinksTab) {
                    content = `
                        <a href="${rawUrl}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg theme-soft-bg theme-text hover:underline font-semibold border theme-border transition-all">
                            <span>Abrir Enlace</span>
                            <span>↗</span>
                        </a>
                    `;
                } else {
                    content = `<a href="${rawUrl}" target="_blank" class="text-sky-500 underline hover:text-sky-400 font-medium">${val}</a>`;
                }
            } else if (!isHeader && isLinksTab && colIdx === 0) {
                content = `<span class="font-bold">${val}</span>`;
            }

            rowsHtml += `<${tag} class="${cellPadding} border-r border-slate-800/50 ${alignClass} ${wrapClass}" style="${styleAttr}">${content}</${tag}>`;
        });

        rowsHtml += `</tr>`;
    });

    // Barra de filtros exclusiva para Call Audit Review
    let filterBarHtml = '';
    if (isCallReview) {
        const agentOptions = Array.from(uniqueAgents).sort().map(a => `<option value="${a}">${a}</option>`).join('');
        const serviceOptions = Array.from(uniqueServices).sort().map(s => `<option value="${s}">${s}</option>`).join('');
        const dateOptions = Array.from(uniqueDates).sort().reverse().map(d => `<option value="${d}">${d}</option>`).join('');

        const selectClass = isLight
            ? 'bg-white border border-slate-300 text-slate-900 rounded-xl px-3 py-1.5 text-xs font-semibold focus:outline-none focus:border-slate-500 shadow-sm'
            : 'bg-slate-950 border border-slate-700 text-slate-100 rounded-xl px-3 py-1.5 text-xs font-semibold focus:outline-none focus:border-slate-500 shadow-inner';

        filterBarHtml = `
            <div class="theme-sub border-b px-6 py-3 flex flex-wrap items-center justify-between gap-3">
                <div class="flex flex-wrap items-center gap-3">
                    <span class="text-[11px] font-extrabold theme-text uppercase tracking-wider flex items-center gap-1.5">
                        🔍 Filtrar Auditorías:
                    </span>

                    <div class="flex items-center gap-1.5">
                        <label for="filter-cr-agent" class="text-[10px] font-bold theme-muted uppercase">Agent:</label>
                        <select id="filter-cr-agent" onchange="applyCallReviewFilters()" class="${selectClass}">
                            <option value="">Todos los Agentes</option>
                            ${agentOptions}
                        </select>
                    </div>

                    <div class="flex items-center gap-1.5">
                        <label for="filter-cr-service" class="text-[10px] font-bold theme-muted uppercase">Service:</label>
                        <select id="filter-cr-service" onchange="applyCallReviewFilters()" class="${selectClass}">
                            <option value="">Todos los Servicios</option>
                            ${serviceOptions}
                        </select>
                    </div>

                    <div class="flex items-center gap-1.5">
                        <label for="filter-cr-date" class="text-[10px] font-bold theme-muted uppercase">Date:</label>
                        <select id="filter-cr-date" onchange="applyCallReviewFilters()" class="${selectClass}">
                            <option value="">Todas las Fechas</option>
                            ${dateOptions}
                        </select>
                    </div>

                    <button onclick="clearCallReviewFilters()" class="px-3 py-1.5 rounded-xl text-xs font-bold theme-soft-bg theme-text border theme-border hover:opacity-85 transition-all">
                        Limpiar Filtros
                    </button>
                </div>

                <span id="cr-visible-count" class="text-[11px] font-bold theme-muted theme-panel px-3 py-1 rounded-full border">
                    ${Math.max(0, visibleRowCounter - 1)} registros
                </span>
            </div>
        `;
    }

    let html = `
        <div class="card-header-bar bg-slate-950/60 border-b border-slate-800 px-6 py-3 flex items-center justify-between shrink-0">
            <div class="flex items-center gap-2">
                <div class="w-2 h-2 rounded-full theme-bg"></div>
                <span class="text-xs font-bold theme-text uppercase tracking-widest">${title}</span>
            </div>
            ${!isCommissions && !isLinksTab ? `
            <span class="text-[10px] theme-muted font-medium theme-sub px-3 py-0.5 rounded-full border">
                ← Desliza horizontalmente →
            </span>` : ''}
        </div>
        ${filterBarHtml}
        <div class="${isCommissions ? 'w-full overflow-hidden' : 'custom-scroll overflow-x-auto'}">
            <table class="${tableLayoutClass} ${textSize} text-left border-collapse">
                <tbody id="${isCallReview ? 'call-review-tbody' : ''}" class="divide-y divide-slate-800/50">
                    ${rowsHtml}
                </tbody>
            </table>
        </div>
    `;

    tableCard.innerHTML = html;
    container.appendChild(tableCard);

    if (isCallReview) {
        const saved = getCallReviewFilters();
        const agentSel = document.getElementById('filter-cr-agent');
        const serviceSel = document.getElementById('filter-cr-service');
        const dateSel = document.getElementById('filter-cr-date');

        if (agentSel && saved.agent) {
            Array.from(agentSel.options).forEach(opt => {
                if (opt.value.toUpperCase() === saved.agent) agentSel.value = opt.value;
            });
        }
        if (serviceSel && saved.service) {
            Array.from(serviceSel.options).forEach(opt => {
                if (opt.value.toUpperCase() === saved.service) serviceSel.value = opt.value;
            });
        }
        if (dateSel && saved.date) {
            dateSel.value = saved.date;
        }

        applyCallReviewFilters();
    }
}

// ==========================================
// MÓDULO DE SUGERENCIAS -> GOOGLE CHAT
// ==========================================
function openSuggestionModal() {
    const modal = document.getElementById('suggestion-modal');
    const status = document.getElementById('sug-status');
    if (status) status.textContent = '';
    if (modal) modal.classList.remove('hidden');
}

function closeSuggestionModal() {
    const modal = document.getElementById('suggestion-modal');
    if (modal) modal.classList.add('hidden');
}

async function sendSuggestionToChat() {
    const name = document.getElementById('sug-name').value.trim();
    const email = document.getElementById('sug-email').value.trim();
    const text = document.getElementById('sug-text').value.trim();
    const status = document.getElementById('sug-status');
    const btn = document.getElementById('sug-submit-btn');

    if (!name || !email || !text) {
        status.className = "text-[11px] font-semibold text-rose-400";
        status.textContent = "Por favor completa todos los campos.";
        return;
    }

    if (!CONFIG.CHAT_WEBHOOK_URL || CONFIG.CHAT_WEBHOOK_URL.includes('PEGA_AQUI')) {
        status.className = "text-[11px] font-semibold text-amber-400";
        status.textContent = "Falta configurar CHAT_WEBHOOK_URL en config.js.";
        return;
    }

    btn.disabled = true;
    btn.textContent = "Enviando...";
    status.className = "text-[11px] font-semibold text-slate-300 animate-pulse";
    status.textContent = "Enviando sugerencia al canal de Google Chat...";

    const chatMessage = {
        text: `💡 *NUEVA SUGERENCIA — EQ & FP CONTROL CENTER*\n\n` +
              `👤 *Agente:* ${name}\n` +
              `📧 *Roundcube:* ${email}\n` +
              `📝 *Sugerencia:*\n${text}`
    };

    try {
        await fetch(CONFIG.CHAT_WEBHOOK_URL, {
            method: 'POST',
            mode: 'no-cors',
            headers: {
                'Content-Type': 'application/json; charset=UTF-8'
            },
            body: JSON.stringify(chatMessage)
        });

        status.className = "text-[11px] font-semibold text-emerald-400";
        status.textContent = "¡Sugerencia enviada correctamente a Google Chat!";
        
        document.getElementById('sug-name').value = '';
        document.getElementById('sug-email').value = '';
        document.getElementById('sug-text').value = '';

        setTimeout(() => {
            closeSuggestionModal();
            btn.disabled = false;
            btn.textContent = "Enviar a Google Chat";
        }, 1500);
    } catch (err) {
        status.className = "text-[11px] font-semibold text-rose-400";
        status.textContent = "Error al enviar la sugerencia. Intenta de nuevo.";
        btn.disabled = false;
        btn.textContent = "Enviar a Google Chat";
    }
}

function refreshCurrentView() {
    switchSection(currentSection);
    startAutoRefresh();
}