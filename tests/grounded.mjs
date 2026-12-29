import {parsePlan as read} from '../agent.js';
// A direction needs evidence in the story. Tests about anything else get a sentence that holds,
// so that each one fails only for what it is about. evidence32.test.mjs tests the rule itself.
const FACT='The town knows what was promised at the harbour gate.';
export function parsePlan(text,options={}) {
    let value;
    try { value=JSON.parse(text.replace(/^[^{]*|[^}]*$/g,'')); } catch { return read(text,options); }
    if (value.evidence!==undefined) return read(text,options);
    return read(text.replace('{',()=>'{"evidence":'+JSON.stringify(FACT)+','),{...options,lore:[...(options.lore??[]),FACT]});
}
