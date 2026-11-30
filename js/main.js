(function () {
  if (!window.gsap || !window.ScrollTrigger) {
    document.documentElement.classList.remove("is-booting");
    return;
  }

  gsap.registerPlugin(ScrollTrigger);

  var motionOK = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function $(root, name) {
    return root.querySelector('[data-anim="' + name + '"]');
  }

  function $all(root, name) {
    return root.querySelectorAll('[data-anim="' + name + '"]');
  }

  function say(section, text) {
    return function () {
      var el = section.querySelector("[data-status]");
      if (el) el.textContent = text;
    };
  }

  function prepDraw(path) {
    if (!path || !path.getTotalLength) return;
    var len = path.getTotalLength();
    gsap.set(path, { strokeDasharray: len, strokeDashoffset: len });
  }

  function timeline() {
    return gsap.timeline({
      paused: true,
      defaults: { ease: "power2.out", duration: 0.55 }
    });
  }

  function stepLabels(tl) {
    return Object.keys(tl.labels)
      .filter(function (name) {
        return name.indexOf("step-") === 0;
      })
      .sort(function (a, b) {
        return tl.labels[a] - tl.labels[b];
      });
  }

  function labelAfter(tl, time) {
    var names = Object.keys(tl.labels).sort(function (a, b) {
      return tl.labels[a] - tl.labels[b];
    });
    for (var i = 0; i < names.length; i++) {
      if (tl.labels[names[i]] > time + 0.001) return names[i];
    }
    return null;
  }

  function currentStepIndex(tl) {
    var steps = stepLabels(tl);
    if (!steps.length) return 0;
    if (tl.progress() >= 1) return steps.length - 1;
    var time = tl.time();
    var completed = 0;
    for (var i = 0; i < steps.length; i++) {
      if (tl.labels[steps[i]] <= time + 0.001) completed = i + 1;
    }
    return Math.min(completed, steps.length - 1);
  }

  function mount(section, build) {
    var tl = build(section);
    var pauseBtn = section.querySelector("[data-pause]");
    var nextBtn = section.querySelector("[data-next]");
    var dotsEl = section.querySelector("[data-dots]");
    var activeTween = null;
    var dotsReady = false;
    var autoPlaying = false;

    function killTween() {
      if (activeTween && activeTween.kill) activeTween.kill();
      activeTween = null;
      autoPlaying = false;
    }

    function ensureDots() {
      if (!dotsEl || dotsReady) return;
      var total = Math.max(stepLabels(tl).length, 1);
      dotsEl.innerHTML = "";
      for (var i = 0; i < total; i++) {
        dotsEl.appendChild(document.createElement("i"));
      }
      dotsReady = true;
    }

    function isPlaying() {
      return !!(activeTween || tl.isActive());
    }

    function isComplete() {
      return tl.progress() >= 1 && !isPlaying();
    }

    var playIcon =
      '<svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8 5.14v13.72L19 12 8 5.14z"/></svg>';
    var pauseIcon =
      '<svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true" focusable="false"><path fill="currentColor" d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>';

    function updateUI() {
      ensureDots();
      var active = currentStepIndex(tl);
      var complete = isComplete();
      if (dotsEl) {
        var dots = dotsEl.querySelectorAll("i");
        for (var i = 0; i < dots.length; i++) {
          dots[i].classList.toggle("is-active", i === active);
        }
      }
      if (pauseBtn) {
        pauseBtn.hidden = complete;
        pauseBtn.innerHTML = autoPlaying ? pauseIcon : playIcon;
        pauseBtn.setAttribute("aria-label", autoPlaying ? "Pause" : "Play");
        pauseBtn.setAttribute("aria-pressed", autoPlaying ? "true" : "false");
        pauseBtn.disabled = !motionOK;
      }
      if (nextBtn) {
        nextBtn.hidden = autoPlaying;
        nextBtn.textContent = complete ? "Restart" : "Next";
        nextBtn.disabled = !motionOK;
      }
    }

    function restart() {
      killTween();
      tl.pause(0);
      updateUI();
    }

    function animateRange(start, end, speed, isAuto) {
      killTween();
      if (!motionOK) {
        tl.pause(end);
        updateUI();
        return;
      }
      if (end <= start + 0.0001) {
        tl.pause(end);
        activeTween = null;
        autoPlaying = false;
        updateUI();
        return;
      }
      activeTween = tl.tweenFromTo(start, end, {
        onUpdate: updateUI,
        onComplete: function () {
          tl.pause(end);
          activeTween = null;
          autoPlaying = false;
          updateUI();
        }
      });
      if (speed && speed !== 1) activeTween.timeScale(speed);
      autoPlaying = !!isAuto;
      updateUI();
    }

    function playThrough() {
      if (!motionOK) return;
      var start = tl.progress() >= 1 ? 0 : tl.time();
      // Play runs at 3× slower than the authored timeline.
      animateRange(start, tl.duration(), 1 / 3, true);
    }

    function goToLabel(labelName) {
      var end = tl.labels[labelName];
      if (end == null) end = tl.duration();
      var start = tl.time();
      if (tl.progress() >= 1 || start >= end) start = 0;
      animateRange(start, end, 1);
    }

    function stepForward() {
      if (!motionOK) {
        tl.progress(1);
        updateUI();
        return;
      }

      if (isComplete()) {
        restart();
        return;
      }

      killTween();
      tl.pause();

      var next = labelAfter(tl, tl.time());
      if (!next) {
        animateRange(tl.time(), tl.duration());
        return;
      }

      goToLabel(next);
    }

    function togglePause() {
      if (!motionOK) return;
      if (autoPlaying) {
        killTween();
        tl.pause();
        updateUI();
        return;
      }
      playThrough();
    }

    if (pauseBtn) pauseBtn.addEventListener("click", togglePause);
    if (nextBtn) nextBtn.addEventListener("click", stepForward);

    if (!motionOK) {
      tl.progress(1);
      updateUI();
      return;
    }

    ScrollTrigger.create({
      trigger: section,
      start: "top 82%",
      end: "bottom 18%",
      onLeave: function () {
        killTween();
        tl.pause();
        updateUI();
      },
      onLeaveBack: function () {
        killTween();
        tl.pause();
        updateUI();
      }
    });

    tl.pause(0);
    updateUI();
  }

  function buildHero(section) {
    var line = $(section, "line");
    var branch = $(section, "branch");
    var commits = section.querySelectorAll("[data-anim='commit']");
    var feature = section.querySelectorAll("[data-anim='feature']");
    prepDraw(line);
    prepDraw(branch);
    gsap.set(commits, { scale: 0, opacity: 0, transformOrigin: "50% 50%" });
    gsap.set(feature, { scale: 0, opacity: 0, transformOrigin: "50% 50%" });
    var tl = timeline();
    tl.to(line, { strokeDashoffset: 0, duration: 0.8, ease: "power1.inOut" });
    tl.to(commits, { scale: 1, opacity: 1, stagger: 0.16, ease: "back.out(1.7)" }, "-=0.2");
    tl.to(branch, { strokeDashoffset: 0, duration: 0.7, ease: "power1.inOut" });
    tl.to(feature, { scale: 1, opacity: 1, stagger: 0.16, ease: "back.out(1.7)" });
    return tl;
  }

  function buildRepository(section) {
    var files = $all(section, "file");
    var badge = $(section, "badge");
    var link = $(section, "link");
    var remote = $(section, "remote");
    gsap.set(files, { opacity: 0, y: 16 });
    gsap.set(badge, { opacity: 0, scale: 0.4, transformOrigin: "50% 50%" });
    gsap.set(remote, { opacity: 0, y: 12 });
    prepDraw(link);
    var tl = timeline();
    tl.call(say(section, "A project folder starts out as ordinary files."));
    tl.to(files, { opacity: 1, y: 0, stagger: 0.14, duration: 0.4 });
    tl.addLabel("step-1");
    tl.to({}, { duration: 0.01 });
    tl.call(say(section, "git init stamps a .git directory onto that folder. That is the history."));
    tl.to(badge, { opacity: 1, scale: 1, duration: 0.45, ease: "back.out(1.8)" });
    tl.addLabel("step-2");
    tl.to({}, { duration: 0.01 });
    tl.call(say(section, "A remote named origin is the hosted copy, on GitHub or somewhere like it."));
    tl.to(link, { strokeDashoffset: 0, duration: 0.55, ease: "power1.inOut" });
    tl.to(remote, { opacity: 1, y: 0, duration: 0.45 }, "-=0.15");
    tl.addLabel("step-3");
    return tl;
  }

  function buildClone(section) {
    var copies = $all(section, "copy");
    var arrow = $(section, "arrow");
    prepDraw(arrow);
    var tl = timeline();
    tl.call(say(section, "The hosted repository already has the full project history."));
    tl.to(arrow, { strokeDashoffset: 0, duration: 0.45, ease: "power1.inOut" });
    tl.addLabel("step-1");
    tl.to({}, { duration: 0.01 });
    tl.call(say(section, "git clone copies the files and the history onto your machine."));
    tl.to(copies, { x: 368, duration: 0.9, stagger: 0.12, ease: "power2.inOut" });
    tl.addLabel("step-2");
    tl.to({}, { duration: 0.01 });
    tl.call(say(section, "origin now points back at the URL you cloned."));
    tl.addLabel("step-3");
    return tl;
  }

  function buildBranch(section) {
    var mainLine = $(section, "mainLine");
    var later = $all(section, "later");
    var branchLine = $(section, "branchLine");
    var feature = $all(section, "feature");
    var label = $(section, "branchLabel");
    prepDraw(mainLine);
    prepDraw(branchLine);
    gsap.set(later, { scale: 0, opacity: 0, transformOrigin: "50% 50%" });
    gsap.set(feature, { scale: 0, opacity: 0, transformOrigin: "50% 50%" });
    gsap.set(label, { opacity: 0, y: 8 });
    var tl = timeline();
    tl.call(say(section, "main is a pointer moving along a line of commits."));
    tl.to(mainLine, { strokeDashoffset: 0, duration: 0.6, ease: "power1.inOut" });
    tl.to(later, { scale: 1, opacity: 1, stagger: 0.15, ease: "back.out(1.7)" }, "-=0.15");
    tl.addLabel("step-1");
    tl.to({}, { duration: 0.01 });
    tl.call(say(section, "A branch splits off. New commits land there, and main stays put."));
    tl.to(branchLine, { strokeDashoffset: 0, duration: 0.7, ease: "power1.inOut" });
    tl.to(feature, { scale: 1, opacity: 1, stagger: 0.16, ease: "back.out(1.7)" }, "-=0.2");
    tl.to(label, { opacity: 1, y: 0 }, "-=0.3");
    tl.addLabel("step-2");
    return tl;
  }

  function buildCommit(section) {
    var oldLine = $(section, "oldLine");
    var newLine = $(section, "newLine");
    var staged = $(section, "staged");
    var seal = $(section, "seal");
    var message = $(section, "message");
    gsap.set(newLine, { opacity: 0 });
    gsap.set(staged, { opacity: 0, scale: 0.6, transformOrigin: "50% 50%" });
    gsap.set(seal, { opacity: 0, scale: 0.5, transformOrigin: "50% 50%" });
    gsap.set(message, { opacity: 0, y: 10 });
    var tl = timeline();
    tl.call(say(section, "You change a line in the working tree."));
    tl.to(oldLine, { opacity: 0, duration: 0.3 });
    tl.to(newLine, { opacity: 1, duration: 0.3 }, "<");
    tl.addLabel("step-1");
    tl.to({}, { duration: 0.01 });
    tl.call(say(section, "git add stages that hunk. Only staged work is committed."));
    tl.to(staged, { opacity: 1, scale: 1, ease: "back.out(1.6)" });
    tl.addLabel("step-2");
    tl.to({}, { duration: 0.01 });
    tl.call(say(section, "The commit seals a snapshot and a message. It is still local."));
    tl.to(seal, { opacity: 1, scale: 1, duration: 0.45, ease: "back.out(1.8)" });
    tl.to(message, { opacity: 1, y: 0 }, "-=0.15");
    tl.addLabel("step-3");
    return tl;
  }

  function buildSync(section) {
    var packet = $(section, "packet");
    var teammate = $(section, "teammate");
    var pulled = $(section, "pulled");
    var slotLabel = section.querySelector('[data-label="slot"]');
    var waitLabel = section.querySelector('[data-label="wait"]');
    gsap.set(teammate, { opacity: 0, scale: 0.5, transformOrigin: "50% 50%" });
    gsap.set(pulled, { opacity: 0 });
    gsap.set([slotLabel, waitLabel], { opacity: 1 });
    var tl = timeline();
    tl.call(say(section, "Your machine has a commit the remote has never seen."));
    tl.to(packet, { x: 352, duration: 0.95, ease: "power2.inOut" });
    tl.to(slotLabel, { opacity: 0, duration: 0.25 }, "-=0.25");
    tl.addLabel("step-1");
    tl.to({}, { duration: 0.01 });
    tl.call(say(section, "Push uploaded it. Then a teammate pushed something you do not have."));
    tl.to(teammate, { opacity: 1, scale: 1, ease: "back.out(1.7)" });
    tl.to(waitLabel, { opacity: 0, duration: 0.25 }, "<");
    tl.addLabel("step-2");
    tl.to({}, { duration: 0.01 });
    tl.call(say(section, "Pull downloads their commit and joins it into your branch."));
    tl.to(pulled, { opacity: 1, duration: 0.2 });
    tl.to(pulled, { x: -352, duration: 0.9, ease: "power2.inOut" }, "-=0.05");
    tl.addLabel("step-3");
    return tl;
  }

  function buildDiff(section) {
    var removed = $(section, "removed");
    var added = $(section, "added");
    var minus = $(section, "minus");
    var plus = $(section, "plus");
    gsap.set([removed, added, minus, plus], { opacity: 0 });
    var tl = timeline();
    tl.call(say(section, "Two versions of the same function sit side by side."));
    tl.to(removed, { opacity: 1, duration: 0.35 });
    tl.to(minus, { opacity: 1, scale: 1, ease: "back.out(2)" }, "<");
    tl.addLabel("step-1");
    tl.to({}, { duration: 0.01 });
    tl.call(say(section, "Red left the file. Green arrived. That pair of lines is the diff."));
    tl.to(added, { opacity: 1, duration: 0.35 });
    tl.to(plus, { opacity: 1, ease: "back.out(2)" }, "<");
    tl.addLabel("step-2");
    return tl;
  }

  function buildMerge(section) {
    var path = $(section, "mergeLine");
    var commit = $(section, "mergeCommit");
    var label = $(section, "mergeLabel");
    prepDraw(path);
    gsap.set(commit, { scale: 0, opacity: 0, transformOrigin: "50% 50%" });
    gsap.set(label, { opacity: 0, y: 8 });
    var tl = timeline();
    tl.call(say(section, "feature and main both moved, so the histories have split."));
    tl.to(path, { strokeDashoffset: 0, duration: 0.75, ease: "power1.inOut" });
    tl.addLabel("step-1");
    tl.to({}, { duration: 0.01 });
    tl.call(say(section, "Merge ties them together with a commit that has two parents."));
    tl.to(commit, { scale: 1, opacity: 1, duration: 0.45, ease: "back.out(1.7)" }, "-=0.15");
    tl.to(label, { opacity: 1, y: 0 }, "-=0.2");
    tl.addLabel("step-2");
    return tl;
  }

  function buildRebase(section) {
    var extraLine = $(section, "extraLine");
    var extra = $(section, "extra");
    var feature = $(section, "feature");
    var oldBranch = $(section, "oldBranch");
    var newLine = $(section, "newLine");
    var labelC = $(section, "labelC");
    var labelD = $(section, "labelD");
    var dots = $all(section, "featureDot");
    prepDraw(extraLine);
    prepDraw(newLine);
    gsap.set(extra, { scale: 0, opacity: 0, transformOrigin: "50% 50%" });
    var tl = timeline();
    tl.call(function () {
      labelC.textContent = "C";
      labelD.textContent = "D";
    });
    tl.call(say(section, "Your branch split off before main gained a new commit."));
    tl.to(extraLine, { strokeDashoffset: 0, duration: 0.4, ease: "power1.inOut" });
    tl.to(extra, { scale: 1, opacity: 1, ease: "back.out(1.7)" }, "-=0.1");
    tl.addLabel("step-1");
    tl.to({}, { duration: 0.01 });
    tl.call(say(section, "Rebase lifts C and D and replays them on top of the latest main."));
    tl.to(feature, { y: -28, duration: 0.28, ease: "power2.out" });
    tl.to(oldBranch, { opacity: 0, duration: 0.3 }, "<");
    tl.to(feature, { x: 130, y: 140, duration: 0.85, ease: "power2.inOut" });
    tl.to(newLine, { strokeDashoffset: 0, duration: 0.45, ease: "power1.inOut" }, "-=0.25");
    tl.to(dots, { stroke: "#0d7a6f", fill: "#e5f5f2", duration: 0.3 });
    tl.call(function () {
      labelC.textContent = "C′";
      labelD.textContent = "D′";
    });
    tl.addLabel("step-2");
    tl.to({}, { duration: 0.01 });
    tl.call(say(section, "Same changes, new hashes. The history now reads as a straight line."));
    tl.addLabel("step-3");
    return tl;
  }

  function buildConflict(section) {
    var yours = $(section, "yours");
    var theirs = $(section, "theirs");
    var sheet = $(section, "sheet");
    var pick = $(section, "pick");
    var loser = $(section, "loser");
    var markers = $all(section, "marker");
    var check = $(section, "check");
    gsap.set(sheet, { opacity: 0, y: 8 });
    gsap.set(pick, { opacity: 0 });
    gsap.set(check, { scale: 0, opacity: 0, transformOrigin: "50% 50%" });
    var tl = timeline();
    tl.call(say(section, "You and main edited the same declaration."));
    tl.to(yours, { x: 78, duration: 0.55, ease: "power2.inOut" });
    tl.to(theirs, { x: -78, duration: 0.55, ease: "power2.inOut" }, "<");
    tl.to([yours, theirs], { opacity: 0, duration: 0.25 });
    tl.addLabel("step-1");
    tl.to({}, { duration: 0.01 });
    tl.call(say(section, "Git stops and writes conflict markers. They are not code."));
    tl.to(sheet, { opacity: 1, y: 0, duration: 0.35 });
    tl.addLabel("step-2");
    tl.to({}, { duration: 0.01 });
    tl.call(say(section, "You choose what remains, delete the markers, and stage the file."));
    tl.to(pick, { opacity: 1, duration: 0.3 });
    tl.to(loser, { opacity: 0.18, duration: 0.3 }, "<");
    tl.to(markers, { opacity: 0, duration: 0.3 });
    tl.to(check, { opacity: 1, scale: 1, ease: "back.out(1.8)" });
    tl.addLabel("step-3");
    return tl;
  }

  function buildPullRequest(section) {
    var line = $(section, "prLine");
    var review = $(section, "review");
    var comment = $(section, "comment");
    var approve = $(section, "approve");
    var fill = $(section, "fill");
    var mergeLabel = $(section, "mergeLabel");
    var mergedLabel = $(section, "mergedLabel");
    var badge = $(section, "badge");
    prepDraw(line);
    gsap.set(review, { opacity: 0, y: 16 });
    gsap.set(comment, { opacity: 0, y: 8 });
    gsap.set(approve, { opacity: 0 });
    gsap.set(fill, { scaleX: 0, opacity: 0, transformOrigin: "0% 50%" });
    gsap.set(mergedLabel, { opacity: 0 });
    gsap.set(badge, { scale: 0, opacity: 0, transformOrigin: "50% 50%" });
    var tl = timeline();
    tl.call(say(section, "A pull request asks: please review this branch against main."));
    tl.to(line, { strokeDashoffset: 0, duration: 0.55, ease: "power1.inOut" });
    tl.to(review, { opacity: 1, y: 0, duration: 0.4 });
    tl.addLabel("step-1");
    tl.to({}, { duration: 0.01 });
    tl.call(say(section, "Reviewers comment on the diff. Checks can run beside the conversation."));
    tl.to(comment, { opacity: 1, y: 0 });
    tl.to(approve, { opacity: 1 });
    tl.addLabel("step-2");
    tl.to({}, { duration: 0.01 });
    tl.call(say(section, "Opening the request does not merge it. Someone still merges the branch."));
    tl.to(fill, { scaleX: 1, opacity: 1, duration: 0.45, ease: "power1.inOut" });
    tl.to(mergeLabel, { opacity: 0, duration: 0.2 });
    tl.to(mergedLabel, { opacity: 1, duration: 0.2 }, "<");
    tl.to(badge, { opacity: 1, scale: 1, ease: "back.out(1.7)" });
    tl.addLabel("step-3");
    return tl;
  }

  function buildIssue(section) {
    var row = $(section, "prRow");
    var openIcon = $(section, "openIcon");
    var closedIcon = $(section, "closedIcon");
    var openText = $(section, "openText");
    var closedText = $(section, "closedText");
    gsap.set(row, { opacity: 0, y: 10 });
    gsap.set(closedIcon, { opacity: 0, scale: 0.6, transformOrigin: "50% 50%" });
    gsap.set(closedText, { opacity: 0 });
    var tl = timeline();
    tl.call(say(section, "An issue is a ticket: a bug, a feature, or a task. Git itself does not store it."));
    tl.to(row, { opacity: 1, y: 0, duration: 0.4 });
    tl.addLabel("step-1");
    tl.to({}, { duration: 0.01 });
    tl.call(say(section, "A pull request can name the issue. Fixes #42 closes it when the request merges."));
    tl.to(openIcon, { opacity: 0, duration: 0.25 });
    tl.to(closedIcon, { opacity: 1, scale: 1, duration: 0.35, ease: "back.out(1.7)" }, "<");
    tl.to(openText, { opacity: 0, duration: 0.2 }, "<");
    tl.to(closedText, { opacity: 1, duration: 0.2 }, "<");
    tl.addLabel("step-2");
    return tl;
  }

  var hero = document.querySelector(".hero-art");
  if (hero) {
    var heroTl = buildHero(hero);
    if (!motionOK) heroTl.progress(1);
    else {
      heroTl.repeat(-1).repeatDelay(1.2).play();
      ScrollTrigger.create({
        trigger: hero,
        start: "top 90%",
        end: "bottom 10%",
        onToggle: function (self) {
          if (self.isActive) heroTl.play();
          else heroTl.pause();
        }
      });
    }
  }

  var builders = {
    repository: buildRepository,
    clone: buildClone,
    branch: buildBranch,
    commit: buildCommit,
    sync: buildSync,
    diff: buildDiff,
    merge: buildMerge,
    rebase: buildRebase,
    conflict: buildConflict,
    "pull-request": buildPullRequest,
    issue: buildIssue
  };

  Object.keys(builders).forEach(function (id) {
    var section = document.getElementById(id);
    if (section) mount(section, builders[id]);
  });

  var links = document.querySelectorAll(".toc a");
  if ("IntersectionObserver" in window) {
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          links.forEach(function (link) {
            link.classList.toggle("is-active", link.getAttribute("href") === "#" + entry.target.id);
          });
        });
      },
      { rootMargin: "-35% 0px -55% 0px" }
    );
    document.querySelectorAll(".concept").forEach(function (section) {
      observer.observe(section);
    });
  }

  document.documentElement.classList.remove("is-booting");

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      ScrollTrigger.refresh();
    });
  }
})();
