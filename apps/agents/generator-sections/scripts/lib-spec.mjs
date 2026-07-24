// lib-spec — load + validate a canonical data.json against spec/data.schema.json.
// The validator is hand-rolled (no ajv dependency in this repo) but checks exactly what
// the schema promises: required fields, types, and row shapes. It exists so a malformed
// data file fails at the normalize/plan step with a named field, not as a half-empty
// brochure discovered at the render check.
import { readFileSync } from 'node:fs';

const KINDS = new Set(['brochure', 'flyer', 'onepager', 'leavebehind']);

const isStr = (v) => typeof v === 'string';
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function checkRows(errors, rows, path, required, optionalStr = []) {
  if (rows === undefined) return;
  if (!Array.isArray(rows)) { errors.push(`${path} must be an array`); return; }
  rows.forEach((row, i) => {
    if (!row || typeof row !== 'object') { errors.push(`${path}[${i}] must be an object`); return; }
    for (const f of required) {
      if (!isStr(row[f]) || !row[f].trim()) errors.push(`${path}[${i}].${f} is required (non-empty string)`);
    }
    for (const f of optionalStr) {
      if (row[f] !== undefined && !isStr(row[f])) errors.push(`${path}[${i}].${f} must be a string`);
    }
  });
}

/** Validate a parsed data object. Returns an array of error strings (empty = valid). */
export function validateData(data) {
  const errors = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) return ['data must be a JSON object'];

  if (!data.property || typeof data.property !== 'object') errors.push('property is required (object with at least .name)');
  else {
    if (!isStr(data.property.name) || !data.property.name.trim()) errors.push('property.name is required (non-empty string)');
    if (data.property.address !== undefined && !isStr(data.property.address)) errors.push('property.address must be a string');
    if (data.property.geo !== undefined) {
      const g = data.property.geo;
      if (!g || typeof g !== 'object' || (g.lat !== undefined && !isNum(g.lat)) || (g.lng !== undefined && !isNum(g.lng))) {
        errors.push('property.geo must be {lat:number, lng:number}');
      }
    }
  }
  if (data.meta !== undefined) {
    if (typeof data.meta !== 'object') errors.push('meta must be an object');
    else if (data.meta.kind !== undefined && !KINDS.has(data.meta.kind)) {
      errors.push(`meta.kind must be one of ${[...KINDS].join('|')}, got ${JSON.stringify(data.meta.kind)}`);
    }
  }
  for (const f of ['description', 'locationDescription', 'legal', 'baseDir']) {
    if (data[f] !== undefined && !isStr(data[f])) errors.push(`${f} must be a string`);
  }
  checkRows(errors, data.facts, 'facts', ['label', 'value']);
  checkRows(errors, data.availability, 'availability', ['suite'], ['floor', 'area', 'rent', 'status', 'available', 'use']);
  checkRows(errors, data.contacts, 'contacts', ['name'], ['title', 'phone', 'email']);
  checkRows(errors, data.pois, 'pois', ['place', 'time']);
  // OM-grade optional blocks (enable the financial / tenants / market / divider sections).
  checkRows(errors, data.contents, 'contents', ['label'], ['page']);
  checkRows(errors, data.tenants, 'tenants', ['name'], ['area', 'note']);
  if (data.financials !== undefined) {
    if (!data.financials || typeof data.financials !== 'object' || Array.isArray(data.financials)) errors.push('financials must be an object');
    else {
      for (const f of ['heading', 'body']) if (data.financials[f] !== undefined && !isStr(data.financials[f])) errors.push(`financials.${f} must be a string`);
      checkRows(errors, data.financials.kpis, 'financials.kpis', ['value', 'label']);
      checkRows(errors, data.financials.lines, 'financials.lines', ['label', 'value'], ['note']);
    }
  }
  if (data.market !== undefined) {
    if (!data.market || typeof data.market !== 'object' || Array.isArray(data.market)) errors.push('market must be an object');
    else {
      for (const f of ['heading', 'body', 'quote']) if (data.market[f] !== undefined && !isStr(data.market[f])) errors.push(`market.${f} must be a string`);
      checkRows(errors, data.market.kpis, 'market.kpis', ['value', 'label']);
      checkRows(errors, data.market.comps, 'market.comps', ['label', 'value'], ['note']);
      checkRows(errors, data.market.highlights, 'market.highlights', ['title'], ['body']);
    }
  }
  for (const f of ['amenities', 'links', 'images']) {
    if (data[f] !== undefined) {
      if (!Array.isArray(data[f])) errors.push(`${f} must be an array of strings`);
      else data[f].forEach((v, i) => { if (!isStr(v)) errors.push(`${f}[${i}] must be a string`); });
    }
  }
  if (data.contactMasked !== undefined && typeof data.contactMasked !== 'boolean') errors.push('contactMasked must be a boolean');
  return errors;
}

/** Read + parse + validate a data.json file. Throws with all problems listed at once. */
export function loadData(path) {
  let data;
  try { data = JSON.parse(readFileSync(path, 'utf8')); }
  catch (err) { throw new Error(`cannot read/parse ${path}: ${err.message}`); }
  const errors = validateData(data);
  if (errors.length) {
    throw new Error(`${path} does not conform to spec/data.schema.json:\n  - ${errors.join('\n  - ')}`);
  }
  return data;
}

/** Heuristic: does this parsed JSON look like a canonical data file (vs a raw record)? */
export function looksCanonical(obj) {
  return !!(obj && typeof obj === 'object' && obj.property && typeof obj.property === 'object' && obj.property.name);
}
