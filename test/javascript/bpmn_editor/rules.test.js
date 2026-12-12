import { test } from 'node:test'
import assert from 'node:assert/strict'
import { evaluate, CATALOG, DEFAULT_ENABLED, isRuleOn, blockPolicy, registerBpmnRule, unregisterBpmnRule, mergeIssues, issuesByElement, ruleList, STRUCTURE_PROFILE } from '../../../app/components/bali/bpmn_editor/model/rules/engine.js'
import { AFAL_RULES } from '../../../app/components/bali/bpmn_editor/model/rules/afal.js'
// AFAL's guidelines, registered as a host does (afal-package.test.js checks
// that without this import they never run).
import '../../../app/frontend/bali/bpmn-editor-afal-rules.js'
import { translator } from '../../../app/components/bali/bpmn_editor/i18n.js'
import { node, flow } from './helpers.js'
import { RULE_EXAMPLES, exampleDocument, exampleOptions, TRANSLATORS } from './support/ruleExamples.js'

const t = translator({})
const ALL_ON = { enabled: CATALOG.map((r) => r.id) }

// The clean flow and, per rule, a flow that breaks it: test/fixtures/
// bpmn_editor/rule_examples.json, shared with the rules gallery preview.
const clean = () => exampleDocument(RULE_EXAMPLES.documents.clean)
const run = (d, config = ALL_ON) => evaluate(d, config, t, { allowed: config.allowed, page: config.page })
const rulesHit = (d, config) => new Set(run(d, config).map((i) => i.rule))
const by = (d, id) => d.nodes.find((n) => n.id === id)

test('the clean flow passes every rule, optional ones included', () => {
  // R20's default minimum is 2 activities and the clean flow has 2.
  assert.deepEqual(run(clean()), [])
})

// The clean flow with a message event before its last end.
function messageBefore (d, name) {
  d.nodes.push(node('m', 'intermediate_catch_event', 'l2', 680, 270, { name, event_definition: { kind: 'message' } }))
  d.edges = d.edges.map((e) => (e.id === 'f5' ? { ...e, target: 'm' } : e))
  d.edges.push(flow('fm', 'm', 'e1'))
}

for (const rule of [...CATALOG, ...AFAL_RULES]) {
  test(`${rule.id} fires on the flow that breaks it, and on nothing else of it`, () => {
    const example = RULE_EXAMPLES.rules[rule.id]
    assert.ok(example, `no breaking case for ${rule.id}`)
    assert.equal(rulesHit(exampleDocument(example.passing)).has(rule.id), false, 'the clean flow passes')
    const config = { ...ALL_ON, ...exampleOptions(example) }
    const broken = exampleDocument(example.failing)
    const issues = run(broken, config).filter((i) => i.rule === rule.id)
    assert.ok(issues.length > 0, `${rule.id} did not fire`)
    for (const issue of issues) {
      assert.ok(issue.message && !issue.message.includes('%{'), `message of ${rule.id} is filled in: ${issue.message}`)
      assert.ok(['error', 'warning'].includes(issue.severity))
    }
  })
}

// The rules gallery preview shows each example with only its own rule switched
// on (`rules: { enabled: [id], options }`), the palette it allows and its sheet:
// with that much, the failing example raises the rule and the passing one not.
for (const [id, example] of Object.entries(RULE_EXAMPLES.rules)) {
  test(`the gallery's ${id} examples: the failing one raises it with only it switched on, the passing one does not`, () => {
    const gallery = (which) => {
      const { allowed, page, options } = exampleOptions(example, which)
      return evaluate(exampleDocument(example[which]), { enabled: [id], options }, t, { allowed, page }).filter((i) => i.rule === id)
    }
    assert.ok(gallery('failing').length > 0, `${id} did not fire`)
    assert.deepEqual(gallery('passing'), [])
  })
}

// Isolated examples: as the gallery shows them — the central rules on as
// they ship, the optional package registered, the example's rule switched on
// with its options — the failing example raises its rule and nothing else
// (bar what its entry declares in `also`), the passing one raises nothing. In
// both languages: each text is { en, es }, checked with that locale's lists.
for (const [id, example] of Object.entries(RULE_EXAMPLES.rules)) {
  for (const [locale, translate] of Object.entries(TRANSLATORS)) {
    test(`the gallery's ${id} examples in ${locale}: the failing one raises only ${id}, the passing one nothing`, () => {
      const raised = (which) => {
        const { allowed, page, options } = exampleOptions(example, which)
        const issues = evaluate(exampleDocument(example[which], locale), { enabled: [id], options }, translate, { allowed, page })
        return [...new Set(issues.map((i) => i.rule))].sort()
      }
      const also = Array.isArray(example.also) ? example.also : ((example.also || {})[locale] || [])
      assert.deepEqual(raised('failing'), [...new Set([id, ...also])].sort())
      assert.deepEqual(raised('passing'), [])
    })
  }
}

test('an example that also breaks another rule says why', () => {
  for (const [id, example] of Object.entries(RULE_EXAMPLES.rules)) {
    if (example.also) assert.ok(example.why && example.why.en && example.why.es, `${id} lists also: without its why in en and es`)
  }
})

// The rules gallery preview reads the same file: it offers exactly the rules
// there are, and says which come from the optional package.
test('every example in rule_examples.json belongs to a rule, and the optional package is marked as such', () => {
  const ids = [...CATALOG, ...AFAL_RULES].map((rule) => rule.id).sort()
  assert.deepEqual(Object.keys(RULE_EXAMPLES.rules).sort(), ids)
  const optional = Object.entries(RULE_EXAMPLES.rules).filter(([, example]) => example.package === 'optional').map(([id]) => id).sort()
  assert.deepEqual(optional, AFAL_RULES.map((rule) => rule.id).sort())
})

test('the issue catalogue and the BPMN-grounded criteria are on by default; the optional rules are off', () => {
  for (const id of ['R01', 'R02', 'R03', 'R05', 'R06', 'R07', 'R08', 'R09', 'R10', 'R11', 'R13', 'R18', 'R21', 'R22', 'R23', 'R24', 'R25', 'R26']) {
    assert.ok(isRuleOn({}, id), `${id} on`)
  }
  // EVI-01, ACT-06 and COM-13 of the criteria matrix turn on R12, R16 and B11.
  for (const id of ['R12', 'R16', 'B11', 'B12', 'B13', 'COM-19', 'COM-20', 'COM-12', 'COM-02', 'DEC-03', 'EST-05', 'EST-01', 'VIS-10', 'EVI-03', 'EVI-05']) assert.ok(isRuleOn({}, id), `${id} on`)
  for (const id of ['R04', 'R14', 'R15', 'R17', 'R19', 'R20', 'B07']) assert.equal(isRuleOn({}, id), false, `${id} off`)
  assert.equal(DEFAULT_ENABLED.size, 42)
})

test('every rule of the criteria matrix names its codes, its chapter and its source', () => {
  for (const rule of ruleList({})) {
    assert.ok(rule.section, `${rule.id} has a section`)
    if (/^[A-Z]{3}-\d\d$/.test(rule.id)) {
      assert.ok(rule.criteria.includes(rule.id), `${rule.id} lists its own code`)
      assert.ok(rule.criteria.every((code) => rule.source.includes(code.split('-')[1]) || rule.source.includes(code)), `${rule.id} cites every code in its source: ${rule.source}`)
    }
  }
})

test('the host disables rules, changes severities and rewrites messages', () => {
  const broken = clean()
  by(broken, 's').name = 'Start'
  assert.equal(rulesHit(broken, {}).has('R06'), true)
  assert.equal(rulesHit(broken, { disabled: ['R06'] }).has('R06'), false)
  const [issue] = evaluate(broken, { severities: { R06: 'warning' }, messages: { R06: 'Name the trigger, not «%{name}».' } }, t).filter((i) => i.rule === 'R06')
  assert.equal(issue.severity, 'warning')
  assert.equal(issue.message, 'Name the trigger, not «%{name}».')
})

test('messages come from the translation table', () => {
  const broken = clean()
  messageBefore(broken, 'Message')
  const es = translator({ rule_R08_message: 'Indica qué comunicación espera «%{name}».' })
  assert.equal(evaluate(broken, {}, es).find((i) => i.rule === 'R08').message, 'Indica qué comunicación espera «Message».')
})

// The example's outer split «Is it valid?» holds the inner split «Supplier
// known?», whose two paths reach the merge on their own.
test('COM-20 names the inner split whose paths skipped their own merge', () => {
  const issue = run(exampleDocument(RULE_EXAMPLES.rules['COM-20'].failing)).find((i) => i.rule === 'COM-20')
  assert.match(issue.message, /^Inside «Is it valid\?», the paths that «Supplier known\?» opens reach «Unnamed merge» separately/)
})

test('COM-20 says the branch split without a gateway when there is no inner split to name', () => {
  const d = exampleDocument(RULE_EXAMPLES.rules['COM-20'].failing)
  by(d, 'g2').type = 'task'
  const issue = run(d).find((i) => i.rule === 'COM-20')
  assert.match(issue.message, /^Inside «Is it valid\?», a path splits without a gateway/)
  assert.ok(run(d).some((i) => i.rule === 'R02' && i.element_id === 'g2'), 'R02 flags the activity that splits')
})

// The inner split «Supplier known?» leads straight to the merge on one side:
// it is a source of the merge itself, first or last as the edges come.
test('COM-20 names the inner split that leads straight to the merge, whatever the order of the edges', () => {
  const d = exampleDocument(RULE_EXAMPLES.rules['COM-20'].failing)
  d.nodes = d.nodes.filter((n) => n.id !== 't3')
  d.edges = d.edges.filter((e) => e.id !== 'a').map((e) => (e.id === 'i1' ? { ...e, target: 'j' } : e))
  for (const edges of [d.edges, [...d.edges].reverse()]) {
    const issue = run({ ...d, edges }).find((i) => i.rule === 'COM-20')
    assert.match(issue.message, /the paths that «Supplier known\?» opens reach/)
  }
})

test('B12 quotes the answer two ways out of a decision share, whatever its case', () => {
  const d = clean()
  d.edges.find((e) => e.id === 'f4').label = ' yes '
  const issue = run(d).find((i) => i.rule === 'B12')
  assert.equal(issue.element_id, 'g')
  assert.match(issue.message, /«Is it valid\?» say the same thing \(«Yes»\)/, 'as the first of the two writes it')
  d.edges.find((e) => e.id === 'f4').label = 'No'
  assert.equal(rulesHit(d).has('B12'), false)
})

test('B12 holds for an inclusive split and among three ways out, and leaves unlabelled ones to R03', () => {
  const d = clean()
  d.nodes.push(node('t3', 'task', 'l1', 560, 160, { name: 'Ask for a credit note' }))
  d.edges.push(flow('f6', 'g', 't3', { label: 'No' }), flow('f7', 't3', 'e2'))
  d.edges = d.edges.filter((e) => e.id !== 'f4').concat(flow('f4', 'g', 'e2', { label: 'Partly' }))
  by(d, 'g').type = 'inclusive_gateway'
  assert.equal(rulesHit(d).has('B12'), false, 'three different answers')
  d.edges.find((e) => e.id === 'f4').label = 'no'
  assert.equal(run(d).find((i) => i.rule === 'B12').element_id, 'g')
  for (const e of d.edges.filter((e) => e.source === 'g')) e.label = ''
  assert.deepEqual([rulesHit(d).has('B12'), rulesHit(d).has('R03')], [false, true])
})

test('B13 flags each sequence flow that crosses an external participant, in or out, and no message flow', () => {
  const d = exampleDocument(RULE_EXAMPLES.rules.B13.failing)
  const issues = run(d).filter((i) => i.rule === 'B13')
  assert.deepEqual(issues.map((i) => i.element_id).sort(), ['f5', 'f6'])
  assert.match(issues.find((i) => i.element_id === 'f5').message, /^The arrow from «Schedule payment» to «Confirm transfer»/)
  d.edges = d.edges.map((e) => (e.id === 'f5' || e.id === 'f6' ? { ...e, type: 'message_flow' } : e))
  assert.equal(rulesHit(d).has('B13'), false)
})

test('B13: two external lanes are two participants; one external lane is one', () => {
  const d = clean()
  d.lanes.push({ id: 'x1', name: 'Bank', kind: 'external', order: 3, size: 180 }, { id: 'x2', name: 'Supplier', kind: 'external', order: 4, size: 180 })
  d.nodes.push(node('b1', 'task', 'x1', 300, 450, { name: 'Confirm transfer' }), node('b2', 'task', 'x1', 500, 450, { name: 'Send statement' }),
    node('s1', 'task', 'x2', 300, 630, { name: 'Issue receipt' }))
  d.edges.push(flow('inside', 'b1', 'b2'), flow('across', 'b2', 's1'))
  assert.deepEqual(run(d).filter((i) => i.rule === 'B13').map((i) => i.element_id), ['across'])
})

test('B13: a node in no lane belongs to the process', () => {
  const d = clean()
  d.lanes.push({ id: 'x1', name: 'Bank', kind: 'external', order: 3, size: 180 })
  d.nodes.push(node('loose', 'task', null, 300, 450, { name: 'Check the statement' }), node('b1', 'task', 'x1', 500, 450, { name: 'Confirm transfer' }))
  d.edges.push(flow('to-process', 't1', 'loose'), flow('to-bank', 'loose', 'b1'))
  assert.deepEqual(run(d).filter((i) => i.rule === 'B13').map((i) => i.element_id), ['to-bank'])
})

test('no element needs a description any more: a decision states its criterion in its name (R08, COM-08)', () => {
  const d = clean()
  for (const n of d.nodes) delete n.documentation
  assert.deepEqual(run(d), [])
})

// COM-06, COM-08 and DEC-01 ask a name of decisions; a parallel split decides nothing.
test('R09: an unnamed split needs a name when it decides, and a parallel split does not', () => {
  const named = (type) => {
    const d = clean()
    Object.assign(by(d, 'g'), { type, name: '' })
    if (type === 'parallel_gateway') for (const e of d.edges) delete e.label
    return run(d).some((i) => i.rule === 'R09' && i.element_id === 'g')
  }
  assert.equal(named('parallel_gateway'), false)
  for (const type of ['exclusive_gateway', 'inclusive_gateway', 'event_based_gateway', 'complex_gateway']) assert.equal(named(type), true, type)
  const yesNo = clean()
  Object.assign(by(yesNo, 'g'), { name: '', marker_visible: false })
  assert.ok(run(yesNo).some((i) => i.rule === 'R09' && i.element_id === 'g'), 'the Yes/No decision')
})

test('a merging gateway needs neither name nor description', () => {
  const d = clean()
  d.nodes.push(node('m', 'exclusive_gateway', 'l2', 700, 330, { name: '' }), node('t3', 'task', 'l2', 580, 330, { name: 'Pay in cash' }))
  d.edges = d.edges.map((e) => (e.id === 'f5' ? { ...e, target: 'm' } : e))
  d.edges.push(flow('x', 'm', 'e1'), flow('y', 'g', 't3', { label: 'Cash' }), flow('z', 't3', 'm'))
  assert.deepEqual(run(d).filter((i) => i.element_id === 'm'), [])
})

test('an element of an external participant connected by a message flow is not disconnected', () => {
  const d = clean()
  d.lanes[1].kind = 'external'
  d.nodes.push(node('p', 'task', 'l2', 300, 300, { name: 'Send invoice' }))
  d.edges.push(flow('m', 'p', 't1', { type: 'message_flow' }))
  // The AFAL guidelines this file registers judge the activity's wording, not its connections.
  assert.deepEqual(run(d, { disabled: AFAL_RULES.map((r) => r.id) }).filter((i) => i.element_id === 'p'), [])
})

test('registered host rules run with the built-in ones and can be removed', () => {
  registerBpmnRule({ id: 'APP1', severity: 'warning', check: (d) => d.nodes.filter((n) => n.type === 'user_task').map((n) => ({ element_id: n.id, message: 'Assign a form.' })) })
  try {
    const issue = evaluate(clean(), {}, t).find((i) => i.rule === 'APP1')
    assert.deepEqual(issue, { rule: 'APP1', element_id: 't1', severity: 'warning', message: 'Assign a form.', source: 'client' })
    assert.ok(ruleList({}).some((r) => r.id === 'APP1' && r.on))
  } finally {
    unregisterBpmnRule('APP1')
  }
  assert.equal(evaluate(clean(), {}, t).some((i) => i.rule === 'APP1'), false)
})

test('a host rule that throws is skipped', () => {
  registerBpmnRule({ id: 'APP2', check: () => { throw new Error('boom') } })
  const original = console.error
  console.error = () => {}
  try {
    assert.deepEqual(evaluate(clean(), {}, t), [])
  } finally {
    console.error = original
    unregisterBpmnRule('APP2')
  }
})

test('server issues join the client ones without repeating them', () => {
  const client = [{ rule: 'R11', element_id: 'n1', severity: 'error', message: 'x', source: 'client' }]
  const merged = mergeIssues(client, [{ rule: 'R11', element_id: 'n1', message: 'dup' }, { rule: 'APP9', element_id: null, severity: 'warning', message: 'Server says' }])
  assert.deepEqual(merged.map((i) => [i.rule, i.source]), [['R11', 'client'], ['APP9', 'server']])
})

test('a server issue about an element deleted since is dropped', () => {
  const merged = mergeIssues([], [{ rule: 'APP2', element_id: 'gone', severity: 'error' }, { rule: 'APP3', element_id: 't1' }, { rule: 'APP4', element_id: null }], clean())
  assert.deepEqual(merged.map((i) => i.rule), ['APP3', 'APP4'])
})

test('a server issue for a rule the client runs goes once the client stops reporting it', () => {
  // The 422 said R01 on t1; the user fixed t1, so the client reports nothing.
  const server = [{ rule: 'R01', element_id: 't1', severity: 'error' }, { rule: 'APP9', element_id: 't1', severity: 'error' }]
  assert.deepEqual(mergeIssues([], server, clean(), {}).map((i) => i.rule), ['APP9'])
  // A rule the client does not run stays the server's.
  assert.deepEqual(mergeIssues([], server, clean(), { disabled: ['R01'] }).map((i) => i.rule), ['R01', 'APP9'])
  assert.deepEqual(mergeIssues([], server, clean(), false).map((i) => i.rule), ['R01', 'APP9'])
})

test('issuesByElement keeps the worst severity per element', () => {
  const map = issuesByElement([{ element_id: 'a', severity: 'warning' }, { element_id: 'a', severity: 'error' }, { element_id: 'b', severity: 'warning' }, { element_id: null, severity: 'error' }])
  assert.deepEqual([...map.entries()], [['a', 'error'], ['b', 'warning']])
})

test('turning a rule off lifts the block that enforces it', () => {
  assert.equal(blockPolicy({}).oneInOneOut, true)
  assert.equal(blockPolicy({ disabled: ['R01', 'R02'] }).oneInOneOut, false)
  assert.equal(blockPolicy({ options: { min_lanes: 3 } }).minLanes, 3)
  assert.equal(blockPolicy({ disabled: ['R21'] }).minLanes, 0)
  assert.equal('noOverlap' in blockPolicy({}), false, 'an overlap is the local arrangement\'s, never a block')
})

// A misspelt id in `rules:` would be ignored without a word.
test('a configured rule id no rule has is warned about once', (context) => {
  const warn = context.mock.method(console, 'warn', () => {})
  const config = { enabled: ['R99', 'R17'], disabled: ['ACT-02'], severities: { 'COM-99': 'warning' }, messages: { R01: 'Custom.' } }
  evaluate(clean(), config, t)
  evaluate(clean(), config, t)
  const said = warn.mock.calls.map((call) => call.arguments[0])
  assert.equal(said.length, 2, said.join(' | '))
  assert.ok(said.some((line) => line.includes('"R99"')))
  assert.ok(said.some((line) => line.includes('"COM-99"')))
})

// Component `rules: false`: a diagram that only has to be drawn (an
// architecture map, a viewer) — nothing is checked and nothing blocks.
test('rules: false runs no rule, registered ones included, and blocks nothing', () => {
  registerBpmnRule({ id: 'APP9', severity: 'error', check: (d) => d.nodes.map((n) => ({ element_id: n.id, message: 'Always.' })) })
  try {
    const broken = { orientation: 'horizontal', lanes: [], nodes: [node('t', 'task', null, 100, 100, { name: 'Task' })], edges: [] }
    assert.ok(evaluate(broken, {}, t).length > 0, 'the same flow has issues with the default rules')
    assert.deepEqual(evaluate(broken, false, t), [])
    assert.ok(ruleList(false).every((rule) => !rule.on))
    assert.deepEqual(Object.values(blockPolicy(false)).filter(Boolean), [], 'every block is off')
  } finally {
    unregisterBpmnRule('APP9')
  }
})

// Component `rules: :structure`: a map of processes is no process model — only
// what holds for any diagram with lanes is checked, and only its blocks apply.
test('rules: structure keeps the structural rules and their blocks, nothing of modelling', () => {
  registerBpmnRule({ id: 'APP8', severity: 'error', check: (d) => d.nodes.map((n) => ({ element_id: n.id, message: 'Always.' })) })
  try {
    const map = {
      orientation: 'horizontal',
      lanes: [{ id: 'l1', name: 'Lane', order: 1, size: 180 }],
      nodes: [
        node('a', 'sub_process', 'l1', 100, 90, { name: 'Billing' }),
        node('b', 'sub_process', 'l1', 110, 95, { name: 'Billing', reference: { id: '1', label: 'Billing' } }),
        node('c', 'task', 'gone', 600, 90, { name: 'x' })
      ],
      edges: [flow('e1', 'a', 'ghost')]
    }
    const rules = [...new Set(evaluate(map, 'structure', t).map((i) => i.rule))].sort()
    assert.deepEqual(rules, ['R11', 'R18', 'R25', 'R26'])
    assert.ok(evaluate(map, {}, t).some((i) => ['R09', 'R12', 'R21', 'R16'].includes(i.rule)), 'the full set finds modelling issues here')
    assert.deepEqual(ruleList('structure').filter((r) => r.on).map((r) => r.id).sort(), [...STRUCTURE_PROFILE].sort())
    const policy = blockPolicy('structure')
    assert.equal(policy.insideLane, true, 'elements stay inside a lane')
    assert.deepEqual(Object.entries(policy).filter(([k, v]) => k !== 'insideLane' && v).map(([k]) => k), [], 'no modelling block')
  } finally {
    unregisterBpmnRule('APP8')
  }
})

// What a person reads names no organization and no spreadsheet: the
// sources cite the organization's guide in the UI's words.
test('no visible text names AFAL or a spreadsheet, in any rule source or UI string', async () => {
  const { DEFAULT_I18N } = await import('../../../app/components/bali/bpmn_editor/i18n.js')
  const { sourceText } = await import('../../../app/components/bali/bpmn_editor/model/rules/engine.js')
  const es = translator({ rules_source_org: 'Guía de modelado de la organización' })
  const forbidden = /afal|excel/i
  const rules = ruleList({})
  assert.ok(rules.some((r) => /\bORG\b/.test(r.source || '')), 'some rule cites the organization’s guide')
  for (const rule of rules) {
    for (const tr of [t, es]) assert.doesNotMatch(sourceText(rule.source, tr), forbidden, rule.id)
  }
  assert.match(sourceText('ORG COM-02, COM-07', es), /^Guía de modelado de la organización COM-02, COM-07$/)
  for (const [key, value] of Object.entries(DEFAULT_I18N)) assert.doesNotMatch(String(value), forbidden, key)
})

// COM-20 over a branch where a parallel split G was already joined (X) and a
// task T then has two ways out that reach the merge M separately.
const joinedThenSplit = () => {
  const d = clean()
  d.lanes = [{ id: 'l1', name: 'Accounts', kind: 'internal', order: 1, size: 600 }]
  d.nodes = [
    node('s', 'start_event', 'l1', 40, 100), node('o', 'exclusive_gateway', 'l1', 120, 100, { name: 'Is it urgent?' }),
    node('g', 'parallel_gateway', 'l1', 200, 100, { name: '' }), node('a', 'task', 'l1', 300, 60, { name: 'Check invoice' }),
    node('b', 'task', 'l1', 300, 160, { name: 'Check order' }), node('x', 'parallel_gateway', 'l1', 400, 100, { name: '' }),
    node('t', 'task', 'l1', 500, 100, { name: 'Review payment' }), node('p', 'task', 'l1', 600, 60, { name: 'Pay supplier' }),
    node('q', 'task', 'l1', 600, 160, { name: 'File receipt' }), node('c', 'task', 'l1', 300, 400, { name: 'Pay now' }),
    node('m', 'exclusive_gateway', 'l1', 700, 100, { name: '' }), node('e', 'end_event', 'l1', 800, 100)
  ]
  d.edges = [flow('1', 's', 'o'), flow('2', 'o', 'g', { label: 'No' }), flow('3', 'o', 'c', { label: 'Yes' }), flow('4', 'g', 'a'), flow('5', 'g', 'b'),
    flow('6', 'a', 'x'), flow('7', 'b', 'x'), flow('8', 'x', 't'), flow('9', 't', 'p'), flow('10', 't', 'q'), flow('11', 'p', 'm'),
    flow('12', 'q', 'm'), flow('13', 'c', 'm'), flow('14', 'm', 'e')]
  return d
}

test('COM-20 does not blame a gateway whose paths were already joined further down', () => {
  const issue = run(joinedThenSplit()).find((i) => i.rule === 'COM-20')
  assert.match(issue.message, /^Inside «Is it urgent\?», a path splits without a gateway and its parts reach «Unnamed merge» separately/)
})

test('COM-20 names the nearest split the skipped paths share, and an unnamed one as a split', () => {
  const d = joinedThenSplit()
  d.edges = d.edges.filter((e) => !['8', '9', '10', '11', '12'].includes(e.id))
    .concat(flow('8', 'x', 'm'), flow('9', 't', 'p'), flow('11', 'p', 'm'), flow('12', 'q', 'm'))
  // g → a, b; a → x → m; b → t → p → m: g is where the skipped paths part.
  d.edges = d.edges.filter((e) => e.id !== '7').concat(flow('7', 'b', 't'))
  d.edges = d.edges.filter((e) => e.id !== '12')
  const issue = run(d).find((i) => i.rule === 'COM-20')
  assert.match(issue.message, /the paths that «Unnamed split» opens reach «Unnamed merge» separately/)
})

test('COM-20: a host text that names %{inner} does not reach the hit without a gateway', () => {
  const config = { ...ALL_ON, messages: { 'COM-20': 'Split %{inner} skips %{name}' } }
  const issue = run(joinedThenSplit(), config).find((i) => i.rule === 'COM-20')
  assert.match(issue.message, /^Inside «Is it urgent\?», a path splits without a gateway/)
})

test('without a translator an unnamed merge is named as ctx.name names it, not by a key', () => {
  const issue = evaluate(joinedThenSplit(), { ...ALL_ON, messages: { 'COM-20': '[%{name}] in [%{opening}]' } }).find((i) => i.rule === 'COM-20')
  assert.equal(issue.message, '[] in [Is it urgent?]')
})

// The diagram of #1704: the outer split's «No» also enters the inner merge X,
// so of the two paths the parallel split G opens, one reaches the merge M
// straight and the other through X. Above M only the opening is common to
// both sources (G and Q): G is inner to the «Yes» branch, not to the graph.
const sharedInnerMerge = () => {
  const d = clean()
  d.lanes = [{ id: 'l1', name: 'Secretariat', kind: 'internal', order: 1, size: 600 }]
  d.nodes = [
    node('s', 'start_event', 'l1', 40, 100), node('o', 'exclusive_gateway', 'l1', 120, 100, { name: 'Any instructions?' }),
    node('i', 'task', 'l1', 200, 60, { name: 'Give instructions' }), node('g', 'parallel_gateway', 'l1', 300, 60, { name: '' }),
    node('x', 'exclusive_gateway', 'l1', 400, 160, { name: '' }), node('c', 'task', 'l1', 500, 160, { name: 'Share' }),
    node('r', 'task', 'l1', 600, 160, { name: 'Review' }), node('q', 'exclusive_gateway', 'l1', 700, 160, { name: 'Follow-up needed?' }),
    node('f', 'end_event', 'l1', 800, 260), node('m', 'exclusive_gateway', 'l1', 800, 60, { name: '' }),
    node('t', 'task', 'l1', 900, 60, { name: 'Classify the request' }), node('e', 'end_event', 'l1', 1000, 60)
  ]
  d.edges = [flow('1', 's', 'o'), flow('2', 'o', 'i', { label: 'Yes' }), flow('3', 'i', 'g'), flow('4', 'g', 'm'), flow('5', 'g', 'x'),
    flow('6', 'o', 'x', { label: 'No' }), flow('7', 'x', 'c'), flow('8', 'c', 'r'), flow('9', 'r', 'q'), flow('10', 'q', 'm', { label: 'Yes' }),
    flow('11', 'q', 'f', { label: 'No' }), flow('12', 'm', 't'), flow('13', 't', 'e')]
  return d
}

test('COM-20 names the inner split when the outer split\'s other branch shares its paths', () => {
  const d = sharedInnerMerge()
  by(d, 'g').type = 'inclusive_gateway'
  by(d, 'g').name = 'Who reviews?'
  const issue = run(d).find((i) => i.rule === 'COM-20')
  assert.equal(issue.element_id, 'm')
  assert.match(issue.message, /^Inside «Any instructions\?», the paths that «Who reviews\?» opens reach «Unnamed merge» separately/)
})

test('COM-20 says that past a parallel inner split an exclusive merge runs what follows once per path', () => {
  const issue = run(sharedInnerMerge()).find((i) => i.rule === 'COM-20')
  assert.match(issue.message, /^Inside «Any instructions\?», the paths that «Unnamed split» opens reach «Unnamed merge» separately/)
  assert.match(issue.message, /everything after «Unnamed merge» would run once per path/)
  const es = evaluate(sharedInnerMerge(), ALL_ON, TRANSLATORS.es).find((i) => i.rule === 'COM-20')
  assert.match(es.message, /todo lo que sigue a «Cierre sin nombre» se haría una vez por cada camino/)
  const inclusive = sharedInnerMerge()
  by(inclusive, 'g').type = 'inclusive_gateway'
  assert.doesNotMatch(run(inclusive).find((i) => i.rule === 'COM-20').message, /once per path/, 'only a parallel split always runs both paths')
})

test('ctx.structure.opening works detached from the structure', () => {
  const check = (_d, ctx) => {
    const { opening } = ctx.structure
    return ctx.nodes.filter((n) => n.id === 'm').map((n) => ({ element_id: n.id, message: String(opening(n).id) }))
  }
  registerBpmnRule({ id: 'APP-OPENING', severity: 'warning', check })
  try {
    assert.equal(run(joinedThenSplit()).find((i) => i.rule === 'APP-OPENING').message, 'o')
  } finally {
    unregisterBpmnRule('APP-OPENING')
  }
})

test('B12 does not tell answers apart by their accents', () => {
  const d = clean()
  d.edges.find((e) => e.source === 'g' && e.label === 'Yes').label = 'Sí'
  d.edges.find((e) => e.source === 'g' && e.label === 'No').label = 'Si'
  assert.match(run(d).find((i) => i.rule === 'B12').message, /«Sí»/)
})

test('the editor blocks a sequence flow across participants by B13, not B02', () => {
  assert.equal(blockPolicy({ disabled: ['B02'] }).sequenceParticipants, true)
  assert.equal(blockPolicy({ disabled: ['B13'] }).sequenceParticipants, false)
  assert.equal(blockPolicy({ disabled: ['B13'] }).messageFlowParticipants, true)
})
