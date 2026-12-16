function validateMonsters(monsters) {
    if (!Array.isArray(monsters)) throw new Error('Expected a monster list.');
    for (const m of monsters) {
        if (typeof m?.name !== 'string' || !m.name.trim() || !Number.isFinite(m.hp) ||
            !Number.isFinite(m.ac) || (m.count != null && (!Number.isSafeInteger(m.count) || m.count < 1))) {
            throw new Error('Check monster names, HP, AC and positive whole quantities.');
        }
        if (m.count == null) m.count = 1;
    }
}
function validatePresets(presets) {
    if (!Array.isArray(presets)) throw new Error('Expected a preset list.');
    for (const preset of presets) {
        if (typeof preset?.name !== 'string' || !preset.name.trim()) throw new Error('Missing preset name.');
        const raw = preset.effects_json ?? [];
        const effects = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (!Array.isArray(effects)) throw new Error('Expected a list of preset effects.');
    }
}

module.exports = { validateMonsters, validatePresets };
