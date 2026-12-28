# Static battlefield overview

This is a client-only presentation change. The campaign server and combat mechanics, formation modifiers, action permissions, simulation timing, casualty logic, and resources remain unchanged.

- Single informative schematic replaces the animated zoom view. Both sides show real current engaged troop and morale totals; infantry, cavalry and artillery counts are summed only from visible engaged armies. Unknown composition is explicitly marked. The pattern illustrates the engine's currently active formation, not tactical positions.
- Formation order effects describe the actual combat modifier in server.js. The player's requested order is separate from the server's last-resolved active formation. Existing automatic selection, manual/automatic artillery (8 gold + 4 iron), reinforcement route/selection and retreat (-10 morale) actions are retained.
- Commander names and available saved historical portrait assets remain accessible, using their existing artwork and commander-intelligence or management navigation. No new portrait or tactical animation.
- No cumulative battle losses are stored by the server. Current strength is not presented as cumulative losses. When an actual final resolution event contains loss numbers, the dialog shows the exact campaign report as final-resolution losses only; otherwise it says no final report is available.
- Component displays a static pattern and updates only relevant changed server snapshots. Persistent real controls retain eligible reinforcement selection and DOM identity through live updates; pending actual orders are guarded, and changing the reinforcement selection alone issues no order.

Dedicated actual isolated mobile browser coverage exercises a real synchronized march creating battle, formation selection, manual artillery exact cost, automatic bombardment, arriving reinforcements, changed round/strength/morale, commander portrait availability, real retreat and persisted capture, plus a natural final combat report and exact server outcome. No live seat or remote persistence is used.
