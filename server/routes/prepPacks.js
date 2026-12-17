const { validateMonsters, validatePresets } = require('../lib/encounterData');
const { isDeepStrictEqual } = require('node:util');
const express = require('express');
const router = express.Router();
const db = require('../db');

/**
 * POST /api/prep-packs/import
 * Imports a JSON Prep Pack and creates an Encounter record.
 * 
 * Expected Schema:
 * {
 *   name: string,
 *   monsters: Array<{ name, hp, ac, initiative_mod, is_hidden, stats }>,
 *   maps: Array<{ name, image_path, grid_size }>,
 *   notes: Array<{ title, content, tags }>,
 *   automation_presets: Array<{ name, preset_type, trigger_phase, effects_json, targets_json, description }>
 * }
 */
function validateEncounterPack(pack) {
    if (!pack || typeof pack !== 'object') throw new Error("Pack must be a JSON object.");
    if (!pack.name || typeof pack.name !== 'string') throw new Error("Pack must have a valid 'name' string.");
    if (!pack.name.trim()) throw new Error('Missing encounter name.');
    validateMonsters(pack.monsters);
    for (const key of ['maps', 'notes', 'automation_presets']) {
        const stored = pack[key + '_json'];
        if (key in pack && stored !== undefined && !isDeepStrictEqual(pack[key], stored)) {
            throw new Error('Conflicting ' + key + ' fields.');
        }
        if (!(key in pack)) pack[key] = stored === undefined ? [] : stored;
    }
    for (const key of ['maps','notes','automation_presets','environment_json','tags']) {
        if (!(key in pack)) pack[key] = [];
        if (!Array.isArray(pack[key]) || !pack[key].every(item => key === 'tags'
            ? typeof item === 'string' : item && typeof item === 'object' && !Array.isArray(item))) {
            throw new Error('Check the ' + key + ' list.');
        }
    }
    if (pack.difficulty != null && typeof pack.difficulty !== 'string') throw new Error('Invalid difficulty.');

    validatePresets(pack.automation_presets);
}

router.post('/import', (req, res) => {
    const pack = req.body;
    try {
        validateEncounterPack(pack);
    } catch (validationErr) {
        return res.status(400).json({ error: validationErr.message });
    }

    try {
        const mapsJson = JSON.stringify(pack.maps || []);
        const notesJson = JSON.stringify(pack.notes || []);
        const presetsJson = JSON.stringify(pack.automation_presets || []);
        const monstersJson = JSON.stringify(pack.monsters || []);

        const result = db.prepare(`
            INSERT INTO encounters (name, monsters, maps_json, notes_json, automation_presets_json, difficulty, tags, environment_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(pack.name, monstersJson, mapsJson, notesJson, presetsJson, pack.difficulty ?? null,
            JSON.stringify(pack.tags), JSON.stringify(pack.environment_json));

        const enc = db.prepare('SELECT * FROM encounters WHERE id = ?').get(result.lastInsertRowid);
        
        enc.tags = pack.tags;
        enc.environment_json = pack.environment_json;
        enc.monsters = JSON.parse(enc.monsters);
        enc.maps_json = JSON.parse(enc.maps_json || '[]');
        enc.notes_json = JSON.parse(enc.notes_json || '[]');
        enc.automation_presets_json = JSON.parse(enc.automation_presets_json || '[]');

        res.status(201).json(enc);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
