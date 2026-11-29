/* global composePersonalizedRitual, previewPersonalizedRitual */
(() => {
  const data = JSON.parse(document.getElementById("catalogue").textContent);
  const select = document.getElementById("cycle");
  const panel = document.getElementById("panel");
  const controls = document.getElementById("controls");
  const actions = document.getElementById("review-actions");
  const sessions = new Map();
  let mode = "journey";
  let cycle;
  let session;

  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function button(label, action, primary = false) {
    const node = el("button", label, primary ? "primary" : "");
    node.type = "button";
    node.onclick = action;
    return node;
  }
  function option(value, label) {
    return new Option(label, value);
  }
  function family(code) { return data.families[code]; }
  const formatLabels = {
    "ÉCRITURE": "À l’écrit", MOUVEMENT: "Par le mouvement",
    OBSERVATION: "Par le regard", SILENCE: "En silence", "AUDIO GUIDÉ": "Narration à lire", SENSATIONS: "À partir des sensations", MOTS: "Avec tes mots"
  };
  const phaseMinutes = { 3: [1, 1, 1], 5: [1, 3, 1], 8: [2, 4, 2], 12: [3, 5, 4] };

  function showSteps(block, practice, format, minutes) {
    const stages = el("ol", null, "practice-steps");
    const spans = phaseMinutes[minutes];
    const middle = practice.actions[format] ?? practice.actions.SILENCE;
    const texts = [practice.opening, minutes >= 8 ? middle + " " + practice.longer : middle, practice.closing];
    for (const [index, text] of texts.entries()) {
      const item = el("li");
      if (spans) item.append(el("strong", spans[index] + " min · "));
      item.append(document.createTextNode(text));
      stages.append(item);
    }
    block.append(stages);
  }

  function showRitual(parent, ritual) {
    const block = el("article", null, "ritual");
    block.append(el("h2", ritual.title), el("p", ritual.guide, "guide"));
    if (ritual.situations) {
      for (const q of cycle.questions) {
        for (const o of q.options) {
          const practice = ritual.situations[o.id];
          if (!practice) continue;
          const details = el("details");
          details.append(el("summary", practice.title), el("p", "Pour la réponse « " + o.label + " »", "muted"));
          const label = el("label", "Façon de pratiquer");
          const format = el("select");
          label.htmlFor = format.id = "read-" + o.id;
          for (const key of Object.keys(practice.actions)) format.append(option(key, formatLabels[key]));
          const steps = el("div");
          const update = () => { steps.replaceChildren(); showSteps(steps, practice, format.value, null); };
          format.onchange = update;
          update();
          details.append(label, format, steps);
          block.append(details);
        }
      }
    }
    parent.append(block);
  }
  function chooseRitual(parent, rituals) {
    if (rituals.length === 1) return showRitual(parent, rituals[0]);
    const label = el("label", "Famille de rituel", "cycle");
    label.htmlFor = "ritual-family";
    const selectFamily = el("select");
    selectFamily.id = label.htmlFor;
    const display = el("div");
    selectFamily.append(option("", "Choisir une famille…"));
    for (const ritual of rituals) selectFamily.append(option(ritual.id, family(ritual.family)));
    selectFamily.onchange = () => {
      display.replaceChildren();
      const ritual = rituals.find(item => item.id === selectFamily.value);
      if (ritual) showRitual(display, ritual);
    };
    parent.append(label, selectFamily, display);
  }
  function changeMode(next) {
    mode = next;
    render(true);
  }

  function showProposal(parent, proposal, previous) {
    const article = el("article", null, "ritual");
    article.append(el("h2", proposal.title));
    const info = [proposal.title !== proposal.topic && proposal.topic,
      formatLabels[proposal.format], proposal.minutes && proposal.minutes + " min"].filter(Boolean);
    if (info.length) article.append(el("p", info.join(" · "), "muted"));
    const times = phaseMinutes[proposal.minutes];
    const parts = [
      { title: "Pour commencer", texts: [proposal.anchor, proposal.instructions[0], proposal.instructions[1]] },
      { title: "Ton geste", texts: [proposal.exercise, proposal.instructions[2], proposal.depth] },
      { title: "Pour terminer", texts: [proposal.instructions[3], proposal.instructions[4]] }
    ];
    for (const [index, part] of parts.entries()) {
      const section = el("section", null, "ritual-part");
      section.append(el("h3", part.title + (times ? " · " + times[index] + " min" : "")));
      for (const text of part.texts.filter(Boolean)) {
        const line = el("p", text);
        if (text === proposal.exercise) line.classList.add("main-exercise");
        if (previous && ![previous.anchor, previous.exercise, previous.depth, ...previous.instructions].includes(text)) {
          line.classList.add("changed-instruction");
        }
        section.append(line);
      }
      article.append(section);
    }
    parent.append(article);
  }

  function showResult() {
    showProposal(panel, composePersonalizedRitual(cycle, session.answers));
    actions.append(
      button("Comparer deux réponses", () => changeMode("compare")),
      button("Modifier les réponses", () => changeMode("edit")),
      button("Vérifier le choix du rituel", () => changeMode("explain")),
      button("Autres cycles", () => changeMode("cycles"))
    );
  }

  function compareSituations() {
    const original = composePersonalizedRitual(cycle, session.answers);
    panel.append(el("p", "Choisis une question puis une autre réponse. Les 14 autres réponses restent identiques. Les consignes qui changent sont marquées d’un trait."));
    const qLabel = el("label", "Question à comparer", "cycle");
    const qSelect = el("select");
    qLabel.htmlFor = qSelect.id = "compare-question";
    for (const q of cycle.questions) qSelect.append(option(q.id, "Jour " + q.day + " · " + q.text));
    qSelect.value = cycle.questions[4].id;
    const label = el("label", "Autre réponse", "cycle");
    const field = el("select");
    label.htmlFor = field.id = "compare-answer";
    const pair = el("div", null, "comparison");
    function redraw() {
      pair.replaceChildren();
      const q = cycle.questions.find(item => item.id === qSelect.value);
      const alternate = composePersonalizedRitual(cycle, { ...session.answers, [q.id]: field.value });
      for (const [choiceId, proposal, changed] of [[session.answers[q.id], original, false], [field.value, alternate, true]]) {
        const choice = q.options.find(o => o.id === choiceId);
        const side = el("section");
        side.append(el("p", (changed ? "Réponse comparée" : "Réponse du questionnaire") + " · « " + choice.label + " »", "cycle"));
        showProposal(side, proposal, changed ? original : null);
        pair.append(side);
      }
    }
    function setQuestion() {
      const q = cycle.questions.find(item => item.id === qSelect.value);
      field.replaceChildren();
      for (const o of q.options.filter(o => o.id !== session.answers[q.id])) field.append(option(o.id, o.label));
      redraw();
    }
    qSelect.onchange = setQuestion;
    field.onchange = redraw;
    setQuestion();
    panel.append(qLabel, qSelect, label, field, pair);
    actions.append(button("Retour au rituel", () => changeMode("journey")));
  }

  function editAnswers() {
    const form = el("form");
    for (let day = 1; day <= 5; day++) {
      const group = el("fieldset");
      group.append(el("legend", "Jour " + day));
      for (const question of cycle.questions.filter(q => q.day === day)) {
        const label = el("label", question.text);
        const field = el("select");
        label.htmlFor = field.id = "edit-" + question.id;
        field.name = question.id;
        for (const choice of question.options) field.append(option(choice.id, choice.label));
        field.value = session.answers[question.id];
        group.append(label, field);
      }
      form.append(group);
    }
    const submit = el("button", "Voir le rituel proposé", "primary");
    submit.type = "submit";
    form.append(submit);
    form.onsubmit = event => {
      event.preventDefault();
      session.answers = Object.fromEntries(new FormData(form));
      changeMode("journey");
    };
    panel.append(form);
    actions.append(button("Annuler et revenir au rituel", () => changeMode("journey")));
  }

  function explainResult() {
    const result = previewPersonalizedRitual(cycle, session.answers);
    panel.append(el("p", "Les besoins et intentions orientent la famille du rituel. En cas d’égalité, le dernier besoin ou la dernière intention parmi les familles à égalité les départage. Chaque réponse précise ensuite une consigne. Pour que le geste central change aussi quand une seule réponse varie, l’atelier alterne entre quatre exercices compatibles avec la famille retenue."));
    const proposal = composePersonalizedRitual(cycle, session.answers);
    panel.append(el("h2", proposal.title));
    if (proposal.family) panel.append(el("p", "Famille retenue · " + family(proposal.family)));
    else panel.append(el("p", "Le thème du cycle sert de point de départ pour ces réponses."));
    const contributions = new Map(result.signals.map(s => [s.option.id, s.family]));
    const situations = new Map(Object.values(result.practices ?? {}).map(s => [s.choiceId, s.practice.title]));
    const list = el("ol");
    for (const question of cycle.questions) {
      const choice = question.options.find(o => o.id === session.answers[question.id]);
      if (!choice) continue;
      let note = "précise la consigne";
      if (contributions.has(choice.id)) {
        note = family(contributions.get(choice.id)) + " (+1)";
        if (choice.reviewedFamily) note += " · association revue dans l’atelier";
      }
      else if (situations.has(choice.id)) note = "situation retenue pour « " + situations.get(choice.id) + " »";
      else if (choice.family) note = "association à vérifier · " + family(choice.family);
      else if (choice.id === result.preferences?.timeChoice?.id) note = "temps choisi";
      else if (choice.practiceFormat) note = "forme du geste central · " + formatLabels[choice.practiceFormat];
      list.append(el("li", "Jour " + question.day + " · « " + choice.label + " » — " + note + " · « " + choice.practiceCue + " »"));
    }
    panel.append(list);
    actions.append(button("Retour au rituel", () => changeMode("journey")));
  }
  function showDay() {
    const day = session.day;
    const answered = Object.keys(session.answers).length;
    panel.append(el("p", "Simulation · les cinq jours peuvent être parcourus à la suite.", "muted"),
      el("h2", "Jour " + day + " sur 5"));
    const progress = el("progress");
    progress.max = 15;
    progress.value = answered;
    progress.setAttribute("aria-label", "Questions renseignées");
    const count = el("p", answered + " réponses sur 15", "muted");
    panel.append(progress, count);
    const form = el("form");
    for (const question of cycle.questions.filter(q => q.day === day)) {
      const group = el("fieldset");
      group.append(el("legend", question.text));
      for (const choice of question.options) {
        const label = el("label", null, "choice");
        const input = el("input");
        input.type = "radio";
        input.required = true;
        input.name = question.id;
        input.value = choice.id;
        input.checked = session.answers[question.id] === choice.id;
        input.onchange = () => {
          session.answers[question.id] = choice.id;
          progress.value = Object.keys(session.answers).length;
          count.textContent = progress.value + " réponses sur 15";
        };
        label.append(input, el("span", choice.label));
        group.append(label);
      }
      form.append(group);
    }
    const actions = el("div", null, "actions");
    if (day > 1) actions.append(button("Jour précédent", () => { session.day--; render(true); }));
    const next = el("button", day < 5 ? "Jour suivant" : "Voir le rituel proposé", "primary");
    next.type = "submit";
    actions.append(next);
    form.onsubmit = event => { event.preventDefault(); session.day++; render(true); };
    form.append(actions);
    panel.append(form);
  }
  function render(focus = false) {
    document.getElementById("journey").setAttribute("aria-pressed", String(mode === "journey"));
    document.getElementById("library").setAttribute("aria-pressed", String(mode === "library"));
    const resultPage = mode === "journey" && session.day === 6;
    const reviewing = resultPage || mode === "edit" || mode === "explain" || mode === "compare";
    controls.hidden = reviewing;
    document.getElementById("page-title").textContent = resultPage ? "Ton rituel personnalisé"
      : mode === "edit" ? "Modifier les réponses" : mode === "explain" ? "Détail du choix"
      : mode === "compare" ? "Comparer deux réponses" : "Rituels personnalisés";
    document.getElementById("page-context").textContent = reviewing
      ? cycle.id + " · " + cycle.title : "Atelier de relecture";
    panel.replaceChildren();
    actions.replaceChildren();
    if (mode === "library") {
      panel.append(el("h2", cycle.title), el("p", cycle.rituals.length + " compositions à relire dans ce cycle."));
      chooseRitual(panel, cycle.rituals);
    } else if (mode === "cycles") {
      panel.append(button(session.day === 6 ? "Revoir le rituel de ce cycle" :
        "Ouvrir le questionnaire de ce cycle", () => changeMode("journey"), true));
      if (cycle.exampleAnswers && Object.keys(session.answers).length === 0) {
        panel.append(button("Voir un exemple avec 15 réponses fictives", () => {
          session.answers = { ...cycle.exampleAnswers };
          session.day = 6;
          changeMode("journey");
        }));
      }
    } else if (mode === "compare") compareSituations();
    else if (mode === "edit") editAnswers();
    else if (mode === "explain") explainResult();
    else if (resultPage) showResult();
    else showDay();
    if (focus) { panel.focus({ preventScroll: true }); panel.scrollIntoView({ block: "start" }); }
  }
  function switchCycle() {
    cycle = data.cycles.find(item => item.id === select.value);
    if (!sessions.has(cycle.id)) sessions.set(cycle.id, { day: 1, answers: {} });
    session = sessions.get(cycle.id);
    render();
  }
  for (const item of data.cycles) select.append(option(item.id, item.id + " · " + item.title));
  const example = JSON.parse(document.getElementById("saved-example").textContent);
  if (example) {
    select.value = example.cycleId;
    if (example.answers) sessions.set(example.cycleId, { day: 6, answers: { ...example.answers } });
  }
  select.onchange = switchCycle;
  for (const id of ["journey", "library"]) {
    document.getElementById(id).onclick = () => { mode = id; render(); };
  }
  switchCycle();
})();
