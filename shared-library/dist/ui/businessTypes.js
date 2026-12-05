// Products configured by the kind of business: each client picks a main business type plus extra types (Business setup);
// each product uses one of them and fills that type's fields (veg / non-veg and spice level for a restaurant, fabric and
// fit for clothing, brand, model and warranty for electronics ...). Pure rules here so they are unit-tested directly.
export const GENERAL = 'GENERAL';
// ---- Business setup -------------------------------------------------------------------------------------------------
/** Types a product can use: the client's types; a type no longer chosen stays offered on a product that has it. */
export function usableTypes(settings, currentCode) {
    if (!settings)
        return [];
    const allowed = new Set([settings.mainType, ...settings.extraTypes]);
    return settings.types.filter((t) => allowed.has(t.code) || t.code === currentCode);
}
export function findType(settings, code) {
    if (!settings)
        return null;
    return settings.types.find((t) => t.code === (code || settings.mainType)) ?? null;
}
/**
 * A client may sell every kind the platform offers, so there is no limit on extra types: each one is a known code
 * (the server rejects unknown ones) and the product form simply offers them all.
 */
export function setupProblem(mainType, _extraTypes) {
    if (!mainType)
        return 'Choose the main kind of business.';
    return '';
}
export function setupRequest(mainType, extraTypes, hiddenFields) {
    const extras = [...new Set(extraTypes.filter((c) => c && c !== mainType))];
    const used = new Set([mainType, ...extras]);
    return { mainType, extraTypes: extras, hiddenFields: [...new Set(hiddenFields.filter((h) => used.has(h.split('.')[0])))] };
}
export function toggleHidden(hidden, typeCode, key) {
    const entry = `${typeCode}.${key}`;
    return hidden.includes(entry) ? hidden.filter((h) => h !== entry) : [...hidden, entry];
}
/** Types removed in the new setup that products still use: those products keep their type but no new ones get it. */
export function removedTypesInUse(settings, mainType, extraTypes) {
    if (!settings)
        return [];
    const kept = new Set([mainType, ...extraTypes]);
    return Object.entries(settings.productsByType)
        .filter(([code, count]) => count > 0 && !kept.has(code))
        .map(([code, count]) => ({ code, count }));
}
// ---- Product fields ------------------------------------------------------------------------------------------------
/** Values from the server as form values (booleans become yes / no, numbers text, lists stay lists). */
export function attributeForm(values) {
    const form = {};
    for (const [key, value] of Object.entries(values ?? {})) {
        if (value === null || value === undefined)
            continue;
        if (Array.isArray(value))
            form[key] = value.map(String);
        else if (typeof value === 'boolean')
            form[key] = value ? 'yes' : 'no';
        else
            form[key] = String(value);
    }
    return form;
}
function isBlank(value) {
    return value === undefined || (Array.isArray(value) ? value.length === 0 : value.trim() === '');
}
/** Problems per field key, matching what the server checks. */
export function validateAttributes(type, form) {
    const errors = {};
    if (!type)
        return errors;
    for (const field of type.fields) {
        const value = form[field.key];
        if (isBlank(value)) {
            if (field.required)
                errors[field.key] = `Enter ${field.label.toLowerCase()}.`;
            continue;
        }
        const text = Array.isArray(value) ? '' : value.trim();
        if (field.kind === 'NUMBER' || field.kind === 'WHOLE') {
            const clean = text.replace(/,/g, '');
            const n = Number(clean);
            if (!/^\d*(\.\d+)?$/.test(clean) || !Number.isFinite(n))
                errors[field.key] = 'Use a number, 0 or more.';
            else if (field.kind === 'WHOLE' && !Number.isInteger(n))
                errors[field.key] = 'Use a whole number.';
        }
        else if (field.kind === 'TEXT' && text.length > 200)
            errors[field.key] = 'Keep it under 200 characters.';
        else if (field.kind === 'LONG_TEXT' && text.length > 2000)
            errors[field.key] = 'Keep it under 2,000 characters.';
        else if (field.kind === 'DATE' && !/^\d{4}-\d{2}-\d{2}$/.test(text))
            errors[field.key] = 'Use a date like 2026-12-31.';
    }
    return errors;
}
/** The fields to send: only the type's own, blanks left out (the server converts text to numbers and yes / no). */
export function attributesRequest(type, form) {
    const out = {};
    if (!type)
        return out;
    for (const field of type.fields) {
        const value = form[field.key];
        if (isBlank(value))
            continue;
        out[field.key] = Array.isArray(value) ? value : value.trim();
    }
    return out;
}
/** Scheduled medicines (H, H1, X) always need a prescription, as the server enforces. */
export function withDerivedFields(type, form) {
    if (type?.prescriptionCheck && ['H', 'H1', 'X'].includes(String(form.schedule ?? '')))
        return { ...form, prescription_required: 'yes' };
    return form;
}
/** How a value reads: "250 g", "Gluten, Milk", "Yes". */
export function displayValue(field, value) {
    if (value === null || value === undefined || value === '')
        return '';
    if (typeof value === 'boolean')
        return value ? 'Yes' : 'No';
    if (Array.isArray(value))
        return value.join(', ');
    const text = String(value);
    if (text === 'yes' || text === 'no')
        return field.kind === 'YES_NO' ? (text === 'yes' ? 'Yes' : 'No') : text;
    if (!field.unit)
        return text;
    return field.unit === '%' ? `${text}%` : `${text} ${field.unit}`;
}
/** The green / red / brown mark food in India carries, from the veg / non-veg field. */
export function foodMark(attributes) {
    const value = String(attributes?.food_type ?? '').toLowerCase();
    if (value === 'veg')
        return 'veg';
    if (value === 'non-veg')
        return 'non-veg';
    if (value === 'egg')
        return 'egg';
    return null;
}
export const FOOD_MARK_COLORS = { veg: '#15803D', 'non-veg': '#B91C1C', egg: '#B45309' };
/** Variant option presets for the type, filled into the "Add options" boxes. */
export function variantPresets(type) {
    return {
        colorLabel: type?.colorLabel || 'Colour',
        sizeLabel: type?.sizeLabel || 'Size',
        colors: (type?.colorPresets ?? []).join(', '),
        sizes: (type?.sizePresets ?? []).join(', '),
    };
}
/** Fields laid out two per row, long text and multi-choice on a row of their own. */
export function fieldSpan(field) {
    return field.kind === 'LONG_TEXT' || field.kind === 'MULTI_CHOICE' ? 2 : 1;
}
/** The GST hint for a type: "Suggested GST 5% · HSN 996331. Restaurant service is ...". */
export function gstHint(type) {
    if (!type)
        return '';
    const parts = [];
    if (type.suggestedGstRate !== null && type.suggestedGstRate !== undefined)
        parts.push(`Suggested GST ${type.suggestedGstRate}%`);
    if (type.suggestedHsn)
        parts.push(`HSN ${type.suggestedHsn}`);
    const head = parts.join(' · ');
    return [head, type.gstNote ?? ''].filter(Boolean).join('. ');
}
