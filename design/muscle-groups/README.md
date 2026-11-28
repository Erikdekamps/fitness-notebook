# Muscle groups: designs

Designs only. This is not built yet.

They look like the app because they are drawn on top of the real `index.html`, with its own look. Every screen is 390 × 844 (iPhone 13), taken at 2×.

## The idea

- Six muscle groups: chest, back, shoulders, arms, legs, core.
- Every machine has a main group, and maybe second groups. Squat: main legs, second core.
- Every group has its own page: its plans, then its machines. First the machines it is the main group of, then the ones it is a second group of.
- A plan can be for a group. "Leg day" is for legs. A plan can also be mixed.

## Screens

| Screen | What it shows |
| --- | --- |
| [01-plans-and-machines.png](01-plans-and-machines.png) | The plans and machines tab: each plan with what it is for, the six groups, then every machine A to Z with its main group in pencil |
| [02-group-legs.png](02-group-legs.png) | One group: the plans for legs, "tap here to make a plan for legs", then its machines by muscle: quads, glutes, and so on |
| [03-group-legs-second.png](03-group-legs-second.png) | Further down: the machines legs is a second group of, each with its own main group |
| [04-machine-groups.png](04-machine-groups.png) | One machine: its muscle groups first (tap one to open it), then what it works and your weights |
| [05-new-plan-for-legs.png](05-new-plan-for-legs.png) | A new plan: pick what it is for. The name is "Leg day" unless you write your own |
| [06-plan-add-by-group.png](06-plan-add-by-group.png) | Adding machines: the group, then a machine of that group. "All" has every machine |
| [07-plan-for-legs.png](07-plan-for-legs.png) | A plan for legs: what it is for (tap to change it), then its machines, each with what it works mostly |

## How a machine gets its groups

Each machine already says what it works mostly, and what else (the `machineList` block of `index.html`). Each of those muscles belongs to one group:

| Group | Muscles |
| --- | --- |
| chest | chest |
| back | back, lats, upper back, lower back, back of the body |
| shoulders | shoulders, back of the shoulders |
| arms | biceps, triceps, forearms, grip |
| legs | quads, glutes, hamstrings, calves, inner thighs |
| core | core |

- The main group is the group of what it works mostly.
- The second groups are the groups of what else it works, without the main group.
- Deadlifts work "the back of the body": main group back, and legs as a second group.
- Cardio has no group. Dumbbells has no group, nor does a machine that is not in the list: they are under "All".

| Group | Main group of | Second group of |
| --- | --- | --- |
| chest | 14 machines | 7 machines |
| back | 26 machines | 18 machines |
| shoulders | 18 machines | 38 machines |
| arms | 27 machines | 39 machines |
| legs | 51 machines | 9 machines |
| core | 10 machines | 28 machines |

## Still to choose

- Legs has 51 machines. Glutes could be a group of its own (15 of them).
- The panel to log a set still has all 147 machines on one wheel. It could get a group wheel too.
