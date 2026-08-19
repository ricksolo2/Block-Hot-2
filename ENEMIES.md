# Enemies

Every Level 1 enemy is driven by `EnemyBrain`, an explicit state machine:
hidden, patrol, alert, chase, telegraph, attack, recover, stunned, and
neutralized. Attacks cannot begin without a visible telegraph state.

| Type | Role | Health | Attack |
| --- | --- | ---: | --- |
| Snake | Grass ambush | 1 | Short lunge after a warning |
| Ninja | Mobile pressure | 3 | Telegraph jump-lunge |
| Cop | Heat pressure | 3 | Telegraph ranged shot |

Detection requires range, vertical proximity, and tile line of sight. Patrols
turn around at walls and ledges. Neutralizing cops adds Heat; other enemy
types add score without increasing Heat.
