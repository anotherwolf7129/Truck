/**
 * The row of checkpoint buttons shared by the start screen, the pause screen
 * and the debrief, so the three can never disagree about where the move can be
 * picked up from.
 */

/** Markup for one button per checkpoint, with `selectedId` highlighted. */
export function checkpointButtons(checkpoints, selectedId = 'start') {
  return checkpoints.map((c) => `
    <button class="checkpoint${c.id === selectedId ? ' selected' : ''}"
      data-checkpoint="${c.id}" title="${c.note}">
      <b>${c.name}</b><span>${c.note}</span>
    </button>`).join('');
}

/** Calls `onPick(id)` when any checkpoint button inside `root` is clicked. */
export function bindCheckpoints(root, onPick) {
  for (const button of root.querySelectorAll('[data-checkpoint]')) {
    button.addEventListener('click', (e) => {
      // A click on a button would otherwise also bubble up to whatever
      // overlay it sits in.
      e.stopPropagation();
      onPick(button.dataset.checkpoint);
    });
  }
}
