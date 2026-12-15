/**
 * İngiliz / Amerikan yazım varyantları. Kaynaklar (ÖSYM, MEB) çoğunlukla İngiliz yazımını kullanır;
 * listede iki yazımdan biri varsa kelime "listede var" sayılır.
 */
const EXCEPTIONS = new Map([
  ['cosy', 'cozy'], ['defence', 'defense'], ['offence', 'offense'], ['licence', 'license'], ['practise', 'practice'],
  ['judgement', 'judgment'], ['ageing', 'aging'], ['grey', 'gray'], ['tyre', 'tire'], ['programme', 'program'],
  ['plough', 'plow'], ['mould', 'mold'], ['sceptical', 'skeptical'], ['aluminium', 'aluminum'], ['jewellery', 'jewelry'],
  ['storey', 'story'], ['kerb', 'curb'], ['manoeuvre', 'maneuver'], ['oestrogen', 'estrogen'], ['paediatric', 'pediatric'],
  ['enquiry', 'inquiry'], ['enrol', 'enroll'], ['fulfil', 'fulfill'], ['instil', 'instill'], ['skilful', 'skillful'],
  ['wilful', 'willful'], ['catalogue', 'catalog'], ['dialogue', 'dialog'], ['analogue', 'analog'],
]);

/** Bir kelimenin olası diğer yazımları (kendisi hariç). */
function spellingVariants(word) {
  const w = word.toLowerCase();
  const out = new Set();
  for (const [uk, us] of EXCEPTIONS) {
    if (w.includes(uk)) out.add(w.replace(uk, us));
    if (w.includes(us)) out.add(w.replace(us, uk));
  }
  const rules = [
    [/is(e|ed|es|ing|ation|ations|er|ers)$/, 'iz$1'], [/iz(e|ed|es|ing|ation|ations|er|ers)$/, 'is$1'],
    [/ys(e|ed|es|ing)$/, 'yz$1'], [/yz(e|ed|es|ing)$/, 'ys$1'],
    [/our(s|ed|ing|able|ably|ite|ites|ful|less)?$/, 'or$1'], [/our(al|ally)$/, 'or$1'],
    [/([^aeiou])or(s|ed|ing|able|ably|ite|ites|ful|less)?$/, '$1our$2'], [/or(al|ally)$/, 'our$1'],
    [/tre(s)?$/, 'ter$1'], [/ter(s)?$/, 'tre$1'],
    [/lled$/, 'led'], [/lling$/, 'ling'], [/ller(s)?$/, 'ler$1'],
    [/([aeiou])led$/, '$1lled'], [/([aeiou])ling$/, '$1lling'],
  ];
  for (const [re, rep] of rules) if (re.test(w)) out.add(w.replace(re, rep));
  // ara ekler: behavioural → behavioral, centre on → center on
  out.add(w.replace(/our(?=al|ite|ab)/g, 'or'));
  out.add(w.replace(/\bcentre\b/g, 'center'));
  out.delete(w);
  return [...out];
}

module.exports = { spellingVariants };
