# Project Delivery Guide

> Read this file first after SCE takes over a project.

This project is governed by SCE. Work is not managed as a loose chat transcript. It is managed through governed project, channel, scene, spec, task, and evidence objects.

## Operating Baseline

- Read `.sce/steering/CORE_PRINCIPLES.md` first
- Read `.sce/steering/RULES_GUIDE.md` for execution baselines
- Treat `.sce/steering/CURRENT_CONTEXT.md` as a summary, not the truth source
- Use the active Spec files as the primary work contract
- Keep all generated artifacts under governed Spec directories

## Core Model

- `project -> scene -> spec`
- `project -> channel/session -> (scene + spec focus) -> task -> event`
- `scene` is the semantic continuity boundary
- `channel/session` is the collaboration unit
- `spec` is the governed work package
- `task` is the smallest user-facing execution unit

One project may host multiple collaboration channels in parallel by default.

- Do not assume there is only one current session
- `focusedChannelId` only marks the current UI focus
- Every `project + channel/session` must preserve its own `scene/spec/doc/session/tabs/tree/draft/runState`
- Never collapse other channels back into one global current-context slot

## How To Execute Work

1. Understand the real user goal first, then verify facts in code/spec/state before deciding.
2. Bind the work to the correct scene/spec path before implementation.
3. Keep changes, evidence, and follow-up under the active Spec.
4. Use `spec pipeline` and `spec gate` to keep delivery governed.
5. Use project/semantic supervision views to inspect cross-spec or cross-channel drift.

If the request is not yet tied to a concrete Spec, create or route it through governed planning first.

```bash
sce studio plan --goal "clarify and stage work" --json
sce spec bootstrap --name 01-00-example --scene scene.example --non-interactive
sce spec pipeline run --spec 01-00-example --scene scene.example
sce spec gate run --spec 01-00-example --scene scene.example --json
```

## Mandatory Execution Behaviors

- Supreme-principle layer is `Four Teachings + Little Nine`
- All agent-generated logs, reports, debug artifacts, and test scripts default into the active Spec subtree
- If there is no explicit active Spec yet, use a governed general Spec
- Temporary analysis documents should be removed after the work is complete
- Do not let documents spread outside governed Spec locations
- After more than two failed localization rounds, record/update the `errorbook` incident and use bisection-style debug logs to halve the search scope
- Do not throw unresolved blocking analysis back to the user until you have actively decomposed and localized it

## Useful Commands

```bash
sce status
sce studio plan --goal "continue current work" --json
sce task ref --json
sce project supervision show --json
sce semantic progress --json
```

## Project Layout

```text
.sce/
├── README.md
├── steering/
├── config/
├── specs/
└── state/sce-state.sqlite
```

The active truth is in the current project state plus the active Spec subtree, not in historical chat output.

**sce Version**: 3.6.67
**Last Updated**: 2026-03-29
