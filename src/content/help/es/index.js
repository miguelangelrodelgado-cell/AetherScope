// Spanish help content. Add new sections here (e.g. globe, weather,
// history, simulation, agriculture) as separate files with their own ids.
import ui from './ui.js';
import predictions from './predictions.js';
import evaluation from './evaluation.js';

export default { ui, entries: { ...predictions, ...evaluation } };
