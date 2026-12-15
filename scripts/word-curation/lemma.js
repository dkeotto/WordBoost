// Basit İngilizce çekim kökü adayları (çoğul, -ed, -ing, -er/-est, -ly hariç)
function baseCandidates(w) {
  const c = new Set();
  const add = x => { if (x && x.length >= 2 && x !== w) c.add(x); };
  if (/ies$/.test(w)) add(w.slice(0, -3) + 'y');
  if (/es$/.test(w)) add(w.slice(0, -2));
  if (/s$/.test(w) && !/ss$/.test(w)) add(w.slice(0, -1));
  if (/ied$/.test(w)) add(w.slice(0, -3) + 'y');
  if (/ed$/.test(w)) { add(w.slice(0, -2)); add(w.slice(0, -1)); if (/(.)\1ed$/.test(w)) add(w.slice(0, -3)); }
  if (/ing$/.test(w)) { add(w.slice(0, -3)); add(w.slice(0, -3) + 'e'); if (/(.)\1ing$/.test(w)) add(w.slice(0, -4)); if (/ying$/.test(w)) add(w.slice(0, -4) + 'ie'); }
  const irregular = { children: 'child', men: 'man', women: 'woman', people: 'person', feet: 'foot', teeth: 'tooth', mice: 'mouse', went: 'go', gone: 'go', made: 'make', took: 'take', taken: 'take', given: 'give', gave: 'give', got: 'get', said: 'say', found: 'find', thought: 'think', brought: 'bring', bought: 'buy', told: 'tell', left: 'leave', felt: 'feel', kept: 'keep', held: 'hold', known: 'know', knew: 'know', seen: 'see', saw: 'see', came: 'come', became: 'become', began: 'begin', begun: 'begin', wrote: 'write', written: 'write', spoke: 'speak', spoken: 'speak', chose: 'choose', chosen: 'choose', grew: 'grow', grown: 'grow', drew: 'draw', drawn: 'draw', ran: 'run', sat: 'sit', stood: 'stand', understood: 'understand', led: 'lead', met: 'meet', paid: 'pay', sent: 'send', spent: 'spend', built: 'build', lost: 'lose', taught: 'teach', caught: 'catch', fought: 'fight', sought: 'seek', fell: 'fall', fallen: 'fall', rose: 'rise', risen: 'rise', broke: 'break', broken: 'break', drove: 'drive', driven: 'drive', ate: 'eat', eaten: 'eat', wore: 'wear', worn: 'wear', hid: 'hide', hidden: 'hide', shook: 'shake', shaken: 'shake', struck: 'strike', stolen: 'steal', stole: 'steal', froze: 'freeze', frozen: 'freeze', forgot: 'forget', forgotten: 'forget', forgave: 'forgive', forgiven: 'forgive', arose: 'arise', arisen: 'arise', bore: 'bear', born: 'bear', borne: 'bear', laid: 'lay', lain: 'lie', meant: 'mean', dealt: 'deal', fed: 'feed', fled: 'flee', bent: 'bend', lent: 'lend', swore: 'swear', sworn: 'swear', tore: 'tear', torn: 'tear', wove: 'weave', woven: 'weave', withdrew: 'withdraw', withdrawn: 'withdraw', undertook: 'undertake', undertaken: 'undertake', overcame: 'overcome', analyses: 'analysis', crises: 'crisis', criteria: 'criterion', phenomena: 'phenomenon', data: 'datum', bacteria: 'bacterium', media: 'medium', theses: 'thesis', hypotheses: 'hypothesis' };
  if (irregular[w]) add(irregular[w]);
  return [...c];
}
module.exports = { baseCandidates };
