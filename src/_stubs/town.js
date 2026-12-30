// STUB: replaced by the town builder (src/town/). Same contract shape, inert.
const none = () => null;
export async function init() {
  return {
    stub: true, update() {}, serialize: none, load() {},
    chat: { post: none, list: () => [], members: () => [], unread: () => 0, markRead() {}, on: () => () => {}, say: none },
    projects: { current: none, history: () => [], templates: () => [] },
    election: { current: () => ({ phase: 'none', closesAt: null, candidates: [] }), nominationsOpen: () => false, declareCandidate: () => false, withdraw: () => false, mayor: none },
    policy: { get: none, all: () => ({}), history: () => [], hoursFor: none },
    electionLinesFor: () => '', promptFacts: () => '',
  };
}
