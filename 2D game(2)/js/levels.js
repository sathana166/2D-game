(function (global) {
  "use strict";

  const LEVELS = [
    {
      id: 1,
      name: "The Silent Aqueduct",
      difficulty: "Easy (Tutorial)",
      objective: "Bounce Weight I off the golden bumper to sync Platform I on the beat.",
      requireSequence: false,
      startEnergy: 100,
      maxEnergy: 120,
      launchCost: 15,
      syncBonus: 25,
      siltPenalty: 10,
      tempoStages: [{ bpm: 68, duration: 999 }],
      theme: {
        bgTop: "#0a2230",
        bgBottom: "#0e3545",
        stone: "#2a4350",
        stoneTrim: "#527c8e",
        water: "#1a88b8",
        waterGlow: "rgba(56, 214, 255, 0.35)",
        gatePos: { x: 1030, y: 270, w: 42, h: 165, label: "AQUEDUCT GATE" }
      },
      tutorials: [
        "Left-Click & Drag Weight I along its canal track so its aim arrow hits the 45° Golden Bumper Wall.",
        "Release when Platform I glows gold inside its central Sync Zone to match the 68 BPM metronome!"
      ],
      weights: [
        {
          id: "w1",
          label: "Weight I",
          x1: 130,
          y1: 530,
          x2: 390,
          y2: 530,
          initialU: 0.16,
          launchDir: { x: 0, y: -1 },
          speed: 550,
          color: "#38d6ff"
        }
      ],
      bumpers: [
        { id: "b1", x1: 210, y1: 290, x2: 360, y2: 140 }
      ],
      walls: [
        { x1: 485, y1: 310, x2: 485, y2: 590 }
      ],
      floodgates: [],
      actuators: [
        { id: "a1", x: 760, y: 210, r: 32, platformId: "p1", order: 1, label: "Actuator I" }
      ],
      platforms: [
        {
          id: "p1",
          label: "Platform I",
          x1: 635,
          y1: 410,
          x2: 885,
          y2: 410,
          w: 76,
          h: 22,
          cadenceMult: 1.0,
          syncHalfWindow: 0.36,
          phaseOffset: 0
        }
      ]
    },

    {
      id: 2,
      name: "The Shifting Canals",
      difficulty: "Medium",
      objective: "Redirect both weights past silted floodgates to sync Platforms I & II.",
      requireSequence: false,
      startEnergy: 110,
      maxEnergy: 140,
      launchCost: 15,
      syncBonus: 25,
      siltPenalty: 10,
      tempoStages: [
        { bpm: 72, duration: 10 },
        { bpm: 98, duration: 9 }
      ],
      theme: {
        bgTop: "#091b2c",
        bgBottom: "#14223d",
        stone: "#28394f",
        stoneTrim: "#577294",
        water: "#1c7ab0",
        waterGlow: "rgba(62, 240, 168, 0.32)",
        gatePos: { x: 455, y: 265, w: 46, h: 110, label: "CENTRAL GATE" }
      },
      tutorials: [
        "Watch the Tempo Shift timer! Platform cadences speed up at 98 BPM and slow down at 72 BPM.",
        "Avoid closed Silted Floodgates (amber warning before closing)—hitting silt drains extra energy!"
      ],
      weights: [
        {
          id: "w1",
          label: "Weight I",
          x1: 110,
          y1: 550,
          x2: 310,
          y2: 550,
          initialU: 0.14,
          launchDir: { x: 0, y: -1 },
          speed: 580,
          color: "#38d6ff"
        },
        {
          id: "w2",
          label: "Weight II",
          x1: 1040,
          y1: 360,
          x2: 1040,
          y2: 560,
          initialU: 0.86,
          launchDir: { x: -1, y: 0 },
          speed: 580,
          color: "#f2c14e"
        }
      ],
      bumpers: [
        { id: "b1", x1: 150, y1: 210, x2: 280, y2: 80 },
        { id: "b2", x1: 560, y1: 90, x2: 680, y2: 210 },
        { id: "b3", x1: 760, y1: 360, x2: 900, y2: 500 }
      ],
      walls: [
        { x1: 425, y1: 260, x2: 425, y2: 600 },
        { x1: 720, y1: 280, x2: 720, y2: 580 }
      ],
      floodgates: [
        { id: "fg1", x1: 565, y1: 245, x2: 655, y2: 245, cycle: [3.6, 1.2, 2.2], phaseOffset: 0 },
        { id: "fg2", x1: 940, y1: 385, x2: 940, y2: 475, cycle: [3.6, 1.2, 2.2], phaseOffset: 2.8 }
      ],
      actuators: [
        { id: "a1", x: 610, y: 330, r: 30, platformId: "p1", order: 1, label: "Actuator I" },
        { id: "a2", x: 830, y: 230, r: 30, platformId: "p2", order: 2, label: "Actuator II" }
      ],
      platforms: [
        {
          id: "p1",
          label: "Platform I",
          x1: 235,
          y1: 420,
          x2: 395,
          y2: 420,
          w: 72,
          h: 22,
          cadenceMult: 1.0,
          syncHalfWindow: 0.31,
          phaseOffset: 0
        },
        {
          id: "p2",
          label: "Platform II",
          x1: 495,
          y1: 515,
          x2: 695,
          y2: 515,
          w: 72,
          h: 22,
          cadenceMult: 1.5,
          syncHalfWindow: 0.29,
          phaseOffset: 0.9
        }
      ]
    },

    {
      id: 3,
      name: "Hydra's Final Rhythm",
      difficulty: "Hard",
      objective: "Synchronize Mechanisms I → II → III in exact sequence amid shifting tempos.",
      requireSequence: true,
      startEnergy: 135,
      maxEnergy: 170,
      launchCost: 15,
      syncBonus: 25,
      siltPenalty: 10,
      tempoStages: [
        { bpm: 78, duration: 8.5 },
        { bpm: 108, duration: 8.0 },
        { bpm: 92, duration: 8.5 }
      ],
      theme: {
        bgTop: "#0a101b",
        bgBottom: "#1d1328",
        stone: "#30273b",
        stoneTrim: "#755a8f",
        water: "#1a6f9c",
        waterGlow: "rgba(242, 193, 78, 0.35)",
        gatePos: { x: 555, y: 120, w: 50, h: 112, label: "HYDRA GATE" }
      },
      tutorials: [
        "Sequence Lock Active: Synchronize Platform I first, then Platform II, then Platform III!",
        "Weights II & III require double-bumper rebounds—plan around shifting floodgates and 3-stage BPM."
      ],
      weights: [
        {
          id: "w1",
          label: "Weight I",
          x1: 90,
          y1: 560,
          x2: 260,
          y2: 560,
          initialU: 0.14,
          launchDir: { x: 0, y: -1 },
          speed: 610,
          color: "#38d6ff"
        },
        {
          id: "w2",
          label: "Weight II",
          x1: 110,
          y1: 280,
          x2: 110,
          y2: 430,
          initialU: 0.85,
          launchDir: { x: 1, y: 0 },
          speed: 610,
          color: "#3ef0a8"
        },
        {
          id: "w3",
          label: "Weight III",
          x1: 920,
          y1: 560,
          x2: 1110,
          y2: 560,
          initialU: 0.14,
          launchDir: { x: 0, y: -1 },
          speed: 610,
          color: "#f2c14e"
        }
      ],
      bumpers: [
        { id: "b1", x1: 100, y1: 250, x2: 240, y2: 110 },
        { id: "b2", x1: 470, y1: 270, x2: 600, y2: 400 },
        { id: "b3", x1: 485, y1: 435, x2: 615, y2: 565 },
        { id: "b4", x1: 950, y1: 120, x2: 1090, y2: 260 },
        { id: "b5", x1: 700, y1: 250, x2: 820, y2: 130 }
      ],
      walls: [
        { x1: 445, y1: 130, x2: 445, y2: 240 },
        { x1: 665, y1: 310, x2: 665, y2: 420 }
      ],
      floodgates: [
        { id: "fg1", x1: 310, y1: 135, x2: 310, y2: 215, cycle: [3.1, 1.1, 2.3], phaseOffset: 0 },
        { id: "fg2", x1: 645, y1: 445, x2: 645, y2: 525, cycle: [3.0, 1.1, 2.3], phaseOffset: 2.0 },
        { id: "fg3", x1: 720, y1: 265, x2: 800, y2: 265, cycle: [2.9, 1.1, 2.4], phaseOffset: 4.0 }
      ],
      actuators: [
        { id: "a1", x: 395, y: 175, r: 28, platformId: "p1", order: 1, label: "Actuator I" },
        { id: "a2", x: 740, y: 485, r: 28, platformId: "p2", order: 2, label: "Actuator II" },
        { id: "a3", x: 760, y: 345, r: 28, platformId: "p3", order: 3, label: "Actuator III" }
      ],
      platforms: [
        {
          id: "p1",
          label: "Platform I",
          x1: 245,
          y1: 255,
          x2: 405,
          y2: 255,
          w: 70,
          h: 22,
          cadenceMult: 1.0,
          syncHalfWindow: 0.28,
          phaseOffset: 0
        },
        {
          id: "p2",
          label: "Platform II",
          x1: 285,
          y1: 470,
          x2: 445,
          y2: 470,
          w: 70,
          h: 22,
          cadenceMult: 1.5,
          syncHalfWindow: 0.27,
          phaseOffset: 1.1
        },
        {
          id: "p3",
          label: "Platform III",
          x1: 830,
          y1: 415,
          x2: 985,
          y2: 415,
          w: 70,
          h: 22,
          cadenceMult: 2.0,
          syncHalfWindow: 0.26,
          phaseOffset: 0.5
        }
      ]
    }
  ];

  global.HYDRA_LEVELS = LEVELS;
})(window);
