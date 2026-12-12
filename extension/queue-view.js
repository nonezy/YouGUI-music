(() => {
  "use strict";

  function shuffleStarts(slots, previous, next) {
    // Only visible slots take part. Match duplicates in order, then pair
    // replacements with unused positions, never with an occupied one.
    const key = item => JSON.stringify([item.current, item.title, item.artist]);
    const origins = new Map();
    for (let i = slots.length - 1; i >= 0; i--) {
      const item = previous[slots[i].index];
      if (!item) continue;
      const id = key(item);
      if (!origins.has(id)) origins.set(id, []);
      origins.get(id).push(i);
    }
    const free = new Set(slots.keys());
    const starts = slots.map(({ index }) => {
      const start = origins.get(key(next[index]))?.pop();
      free.delete(start);
      return start;
    });
    const remaining = [...free];
    // Swap adjacent free slots so a full replacement doesn't collapse
    // every row into the centre at the same time.
    for (let i = 1; i < remaining.length; i += 2) {
      [remaining[i - 1], remaining[i]] = [remaining[i], remaining[i - 1]];
    }
    let replacement = 0;
    return starts.map(start => start ?? remaining[replacement++]);
  }

  function mount(root, { player, icon, safeImage, reducedMotion, isVisible }) {
    const find = (selector) => root.querySelector(selector);
    const queueList = find(".queue-list");
    const queueScroll = find(".queue-scroll");
    const queueEmpty = find(".queue-empty");
    let renderedQueue;
    let shuffleMotion;
    let latestQueue;

    function finishShuffle() {
      if (!shuffleMotion) return;
      clearTimeout(shuffleMotion.timer);
      for (const animation of shuffleMotion.animations) animation.cancel();
      shuffleMotion = null;
      queueList.classList.remove("shuffling");
      queueList.inert = false;
      if (isVisible()) renderQueue(latestQueue);
    }

    function visibleRows() {
      const slots = [];
      const top = queueScroll.scrollTop;
      const bottom = top + queueScroll.clientHeight;
      for (let index = 0; index < queueList.children.length; index++) {
        const row = queueList.children[index];
        const y = row.offsetTop;
        if (y >= bottom) break;
        if (y + row.offsetHeight > top) slots.push({ index, row, top: y });
      }
      return slots;
    }

    // The mini-player transition only needs a still of the visible rows.
    function copyPanel() {
      const panel = queueScroll.parentElement;
      const copy = panel.cloneNode(false);
      for (const child of panel.children) copy.append(child.cloneNode(child !== queueScroll));
      const list = queueList.cloneNode(false);
      const visible = visibleRows();
      list.style.height = queueList.offsetHeight + "px";
      if (visible.length) list.style.paddingTop = visible[0].top - queueList.offsetTop + "px";
      for (const { row } of visible) list.append(row.cloneNode(true));
      copy.querySelector(".queue-scroll").append(list);
      return copy;
    }

    function moveShuffleTiles() {
      const motion = shuffleMotion;
      // Lazy thumbnail loads and selection changes can arrive before the reorder.
      if (latestQueue.length === renderedQueue.length && latestQueue.every((item, index) =>
        item.title === renderedQueue[index].title && item.artist === renderedQueue[index].artist)) {
        return;
      }

      // Lay out the real result while metadata is hidden. Every tile finishes
      // at its own natural position, even if the queue grew or shrank.
      clearTimeout(motion.timer);
      motion.moving = true;
      const previous = renderedQueue;
      drawQueue(latestQueue);
      const slots = visibleRows();

      const starts = shuffleStarts(slots, previous, renderedQueue);
      slots.forEach(({ row, top }, i) => {
        const delta = slots[starts[i]].top - top;
        if (!delta) return;
        const lane = delta > 0 ? 13 : -13;
        motion.animations.push(row.animate([
          { transform: `translateY(${delta}px)` },
          { transform: `translate(${lane}px,${delta * .56}px) scaleX(.95)`, offset: .46 },
          { transform: "none", offset: .92 },
          { transform: "none" },
        ], { duration: 1150, easing: "cubic-bezier(.36,0,.28,1)" }));
      });

      Promise.allSettled(motion.animations.map(animation => animation.finished)).then(() => {
        if (shuffleMotion !== motion) return;
        motion.revealing = true;
        renderQueue(latestQueue);
        queueList.getBoundingClientRect();
        queueList.classList.remove("shuffling");
        motion.timer = setTimeout(finishShuffle, 263);
      });
    }

    function toggleShuffle() {
      if (shuffleMotion) return;
      if (!isVisible() || reducedMotion.matches || renderedQueue?.length < 2) {
        player.toggleShuffle();
        return;
      }
      shuffleMotion = { animations: [], ready: false, moving: false, revealing: false };
      queueList.inert = true;
      queueList.classList.add("shuffling");
      if (!player.toggleShuffle()) {
        finishShuffle();
        return;
      }
      shuffleMotion.timer = setTimeout(() => {
        shuffleMotion.ready = true;
        shuffleMotion.timer = setTimeout(finishShuffle, 900);
        moveShuffleTiles();
      }, 263);
    }

    function renderQueue(queue) {
      latestQueue = queue;
      if (queue === renderedQueue) return;
      if (shuffleMotion && !shuffleMotion.revealing) {
        if (shuffleMotion.ready && !shuffleMotion.moving) moveShuffleTiles();
        return;
      }
      drawQueue(queue);
    }

    function drawQueue(queue) {
      const previousCurrent = queueList.querySelector('[aria-current="true"]');
      const previousVisible = previousCurrent && previousCurrent.offsetTop < queueScroll.scrollTop + queueScroll.clientHeight &&
        previousCurrent.offsetTop + previousCurrent.offsetHeight > queueScroll.scrollTop;
      const sameTracks = renderedQueue?.length === queue.length && queue.every((item, index) => {
        const old = renderedQueue[index];
        return item.title === old.title && item.artist === old.artist && item.artwork === old.artwork;
      });
      if (sameTracks) {
        queue.forEach((item, index) => {
          if (item.current !== renderedQueue[index].current) {
            markCurrent(queueList.children[index].firstElementChild, item.current);
          }
        });
      } else {
        replaceRows(queue);
      }
      renderedQueue = queue;
      const current = queueList.querySelector('[aria-current="true"]');
      if (current && (!previousCurrent || previousVisible)) {
        const top = current.offsetTop;
        const bottom = top + current.offsetHeight;
        const visibleTop = queueScroll.scrollTop;
        const visibleBottom = visibleTop + queueScroll.clientHeight;
        if (top < visibleTop || bottom > visibleBottom) {
          queueScroll.scrollTo({
            top: top < visibleTop ? top - 4 : bottom - queueScroll.clientHeight + 4,
            behavior: previousCurrent && !shuffleMotion && !reducedMotion.matches ? "smooth" : "instant",
          });
        }
      }
    }

    function markCurrent(row, current) {
      if (!current) {
        row.removeAttribute("aria-current");
        row.querySelector(".queue-current")?.remove();
        return;
      }
      row.setAttribute("aria-current", "true");
      const indicator = document.createElement("span");
      indicator.className = "queue-current";
      indicator.innerHTML = icon("play");
      row.append(indicator);
    }

    function replaceRows(queue) {
      queueScroll.hidden = queue.length === 0;
      queueEmpty.hidden = queue.length > 0;

      const active = root.activeElement?.closest(".queue-track");
      const activeIndex = active?.dataset.index;
      const fragment = document.createDocumentFragment();
      queue.forEach((item, index) => {
        const li = document.createElement("li");
        li.className = "queue-item";
        const row = document.createElement("button");
        row.type = "button";
        row.className = "queue-track";
        row.dataset.index = index;
        row.title = [item.title, item.artist].filter(Boolean).join(" · ");

        const thumb = document.createElement("span");
        thumb.className = "queue-thumb";
        const thumbnail = safeImage(item.artwork);
        if (thumbnail) {
          const img = document.createElement("img");
          img.loading = "lazy";
          img.decoding = "async";
          img.alt = "";
          img.addEventListener("error", () => img.remove(), { once: true });
          img.src = thumbnail;
          thumb.append(img);
        }
        thumb.insertAdjacentHTML("afterbegin", icon("music"));

        const info = document.createElement("span");
        info.className = "queue-meta";
        const title = document.createElement("span");
        title.className = "queue-title";
        title.dir = "auto";
        title.textContent = item.title;
        const byline = document.createElement("span");
        byline.className = "queue-artist";
        byline.dir = "auto";
        byline.textContent = item.artist || "";
        info.append(title, byline);
        row.append(thumb, info);
        if (item.current) markCurrent(row, true);
        li.append(row);
        fragment.append(li);
      });
      queueList.replaceChildren(fragment);
      if (activeIndex !== undefined) {
        queueList.querySelector('[data-index="' + activeIndex + '"]')?.focus({ preventScroll: true });
      }
    }

    queueList.addEventListener("click", (event) => {
      const selected = event.target.closest(".queue-track");
      if (selected) player.selectQueue(Number(selected.dataset.index));
    });

    return { render: renderQueue, shuffle: toggleShuffle, cancel: finishShuffle, copyPanel };
  }

  globalThis.YouGUIQueueView = { mount };
})();
