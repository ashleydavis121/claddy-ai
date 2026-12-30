import { h, icon } from '../ui.js';
const CARDS = [
  ['live', 'Live Preview', 'eye', '#2ee66b', 'Build a website or app and watch it appear'], ['chat', 'Chat', 'chat', '#c07bff', 'Ask anything, attach files and pictures'],
  ['writing', 'Writing Assistant', 'pencil', '#ff5fc4', 'Improve, shorten, translate or draft'], ['code', 'Code Assistant', 'code', '#4fc3ff', 'Explain, fix, test and run code'],
  ['images', 'Image Maker', 'image', '#4aa8ff', 'Create pictures, posters and banners'], ['analysis', 'File Analysis', 'filetext', '#a78bfa', 'Get answers from PDFs, Word and Excel files'],
  ['documents', 'Documents', 'doc', '#4a86ff', 'Write and export to Word'], ['spreadsheets', 'Spreadsheets', 'sheet', '#27d865', 'Tables with formulas, export to Excel'],
  ['presentations', 'Presentations', 'slides', '#ff7a4a', 'Make slides, present, export to PowerPoint'], ['media', 'Audio & Video', 'video', '#e055ff', 'Record, read aloud, trim and transcribe'],
  ['search', 'Web Search', 'search', '#a78bfa', 'Research with sources you can check'], ['agents', 'AI Agents', 'agent', '#5aa0ff', 'Helpers that work through steps for you'],
  ['models', 'AI Models', 'bot', '#c07bff', "Choose and set up Claddy's own AI"], ['tools', 'Custom Tools', 'tools', '#ffb52e', 'Turn your own instructions into simple forms'],
];
export const toolCards = () => h('div', { class: 'cards' }, CARDS.map(([r, t, ic, c, d]) => { const i = icon(ic); i.style.stroke = c; return h('a', { class: 'card', href: '#/' + r }, i, h('span', {}, h('strong', {}, t), h('span', { class: 'soft small block' }, d))); }));
export default async function () { return { title: 'AI Tools', el: h('div', { class: 'wrap' }, h('p', { class: 'soft' }, 'Everything Claddy AI can do, in one place.'), toolCards()) }; }
