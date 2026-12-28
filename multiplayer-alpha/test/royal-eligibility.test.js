const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
const declaration = source.split('\n').find(line => line.startsWith('function royalEligible(c)'));
assert.ok(declaration, 'royal eligibility function exists');
function eligible(date, overrides = {}, state = {}) {
  const candidate = ['candidate', 'GB', 'Test noble', '1764-06-15', '1820-01-01', null, 'F', '', null];
  Object.assign(candidate, overrides);
  const context = {dateLabel: () => date, game: state, candidate};
  return vm.runInNewContext(declaration + '\nroyalEligible(candidate)', context);
}
test('dynastic eligibility starts on the sixteenth birthday', () => {
  assert.equal(eligible('1780-06-14'), false);
  assert.equal(eligible('1780-06-15'), true);
  assert.equal(eligible('1780-06-16', {6:'M'}), true);
});
test('death, historical availability and marriage cutoff remain enforced', () => {
  assert.equal(eligible('1820-01-01'), false);
  assert.equal(eligible('1780-06-15', {8:'1781-01-01'}), false);
  assert.equal(eligible('1781-01-01', {8:'1781-01-01'}), true);
  assert.equal(eligible('1781-01-01', {5:'1781-01-01'}), false);
});
test('active marriages and eliminated nations remain ineligible', () => {
  assert.equal(eligible('1781-01-01', {}, {marriages:[{spouses:['candidate','other']}]}), false);
  assert.equal(eligible('1781-01-01', {}, {marriages:[{spouses:['candidate','other'],ended:true}]}), true);
  assert.equal(eligible('1781-01-01', {}, {eliminated:['GB']}), false);
});
