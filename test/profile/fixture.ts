/** A profile with every mandatory value, as a project would write it. */
export const COMPLETE_PROFILE = `schema: 1
project:
  name: shop
  language: es
  lead: ana # decides the priorities
  purpose: Sell spare parts
  users: Garage owners
  terms:
    - { term: SKU, meaning: One product that can be sold }
team:
  - { id: ana, name: Ana, github: ana-dev }
  - { id: luis, name: Luis, github: luis-dev }
host: github
repos:
  - id: back
    path: ./back
    branch: main
    owner: ana
    commands:
      install: { run: npm ci, verified: 2027-01-08 }
      build: { notApplicable: Interpreted service }
      test: { run: npm test }
      format: { run: npm run format }
      start: { notApplicable: Library }
    worktree:
      prepare: { run: npm ci }
    ports: []
  # The web shop.
  - id: front
    path: ./front
    branch: main
    owner: luis
    commands:
      install: { run: npm ci }
      build: { run: npm run build }
      test: { run: npm test }
      format: { run: npm run format }
      start: { run: 'npm start -- --port {WEB_PORT}' }
    worktree:
      prepare: { notApplicable: Nothing to install }
    ports:
      - { name: WEB_PORT, port: 4200 }
      - { name: API_PORT, port: 4300 }
architecture:
  summary: A web client and an API
  needsApproval: [ new module ]
triage:
  minor: Change a label
  medium: Add a filter
  complex: Change the payment flow
security:
  surface: [ authentication ]
`;

/** Replaces one fragment and fails when the fixture does not contain it. */
export function edited(from: string, to: string, source = COMPLETE_PROFILE): string {
  if (!source.includes(from)) throw new Error(`the fixture does not contain "${from}"`);
  return source.replace(from, to);
}
