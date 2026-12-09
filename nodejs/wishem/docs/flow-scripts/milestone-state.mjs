// The state of a milestone from its counts and its release.
export const milestoneState = ({ released, done, progress, open }) =>
  progress ? 'progress'
  : !released ? 'held'
  : !open ? 'complete'
  : done ? 'paused'
  : 'todo'
