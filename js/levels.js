(function (global) {
  "use strict";

  /**
   * Level definitions for CHAMELEON MONOCHORD (G0908)
   * Logical canvas dimensions: 1200 x 680
   */
  const LEVELS = [
    {
      id: 1,
      name: "The Awakening Vines",
      difficulty: "Easy",
      theme: {
        skyTop: "#0a2e22",
        skyBottom: "#144b36",
        canopy: "#0e3b2b",
        vinePrimary: "#238b5d",
        vineAccent: "#4af2ba",
        flowerColors: ["#ff6ec7", "#ffd166", "#4de3ff"],
        platformTop: "#3bd688",
        platformBody: "#1a4d3a",
        ambientGlow: "rgba(74, 242, 186, 0.16)",
        hasJungleCore: false
      },
      spawn: { x: 105, y: 465 },
      portal: { x: 1055, y: 410, r: 34 },
      tutorials: [
        "Use A / D to move and W / Space to jump. Cross the cracked amber tile within 2 seconds!",
        "Click & drag the glowing pigment node (or press E + Arrow Keys) to tune String I to 1 : 2 and extend the vine bridge."
      ],
      platforms: [
        { id: "p_start", x: 45, y: 520, w: 255, h: 36, type: "solid" },
        { id: "c_1", x: 340, y: 520, w: 96, h: 24, type: "crumble" },
        { id: "p_mid", x: 475, y: 480, w: 205, h: 38, type: "solid" },
        { id: "m_bridge1", x: 695, y: 470, w: 195, h: 24, type: "mechanism", active: false, label: "Vine Bridge I" },
        { id: "p_end", x: 910, y: 470, w: 245, h: 42, type: "solid" }
      ],
      strings: [
        {
          id: "s1",
          label: "String I",
          x1: 420,
          y1: 185,
          x2: 810,
          y2: 185,
          targetA: 1,
          targetB: 2,
          initialT: 0.72,
          tolerance: 0.026,
          baseColor: "#4de3ff",
          accentColor: "#ff5ca8",
          mechanismId: "m_bridge1",
          requires: null,
          couplesTo: null,
          couplingFactor: 0,
          waveSpeed: 6.5
        }
      ],
      predators: [
        { id: "eye_l1_a", x: 255, y: 255, active: false, range: 170, angleDeg: 90, sweepDeg: 25, cycle: [99, 1, 1] },
        { id: "eye_l1_b", x: 965, y: 235, active: false, range: 170, angleDeg: 90, sweepDeg: 25, cycle: [99, 1, 1] }
      ]
    },

    {
      id: 2,
      name: "The Camouflage Trap",
      difficulty: "Medium",
      theme: {
        skyTop: "#0e1b2e",
        skyBottom: "#231a3d",
        canopy: "#18283a",
        vinePrimary: "#2b6b59",
        vineAccent: "#b36bff",
        flowerColors: ["#c77dff", "#4de3ff", "#ff8fab"],
        platformTop: "#49c99b",
        platformBody: "#1e2e42",
        ambientGlow: "rgba(179, 107, 255, 0.14)",
        hasJungleCore: false
      },
      spawn: { x: 90, y: 485 },
      portal: { x: 1095, y: 310, r: 34 },
      tutorials: [
        "Beware the camouflaged predator eye! Stop outside its crimson detection cone when it awakens.",
        "Tune String I (1:2) for the first vine bridge, then String II (1:3) to unlock the upper ruin path."
      ],
      platforms: [
        { id: "p_start", x: 40, y: 540, w: 215, h: 36, type: "solid" },
        { id: "c_1", x: 295, y: 510, w: 84, h: 24, type: "crumble" },
        { id: "m_bridge1", x: 420, y: 475, w: 165, h: 24, type: "mechanism", active: false, label: "Lotus Span" },
        { id: "p_mid", x: 620, y: 445, w: 155, h: 36, type: "solid" },
        { id: "c_2", x: 805, y: 410, w: 72, h: 24, type: "crumble" },
        { id: "m_bridge2", x: 905, y: 375, w: 105, h: 24, type: "mechanism", active: false, label: "Orchid Bridge" },
        { id: "p_end", x: 1020, y: 370, w: 145, h: 40, type: "solid" }
      ],
      strings: [
        {
          id: "s1",
          label: "String I",
          x1: 170,
          y1: 165,
          x2: 530,
          y2: 205,
          targetA: 1,
          targetB: 2,
          initialT: 0.74,
          tolerance: 0.024,
          baseColor: "#4af2ba",
          accentColor: "#c77dff",
          mechanismId: "m_bridge1",
          requires: null,
          couplesTo: null,
          couplingFactor: 0,
          waveSpeed: 7.4
        },
        {
          id: "s2",
          label: "String II",
          x1: 660,
          y1: 195,
          x2: 1050,
          y2: 155,
          targetA: 1,
          targetB: 3,
          initialT: 0.64,
          tolerance: 0.024,
          baseColor: "#4de3ff",
          accentColor: "#ff5ca8",
          mechanismId: "m_bridge2",
          requires: null,
          couplesTo: null,
          couplingFactor: 0,
          waveSpeed: 8.2
        }
      ],
      predators: [
        {
          id: "pred_l2_a",
          x: 695,
          y: 260,
          active: true,
          range: 245,
          angleDeg: 95,
          sweepDeg: 32,
          cycle: [3.2, 1.45, 2.1]
        }
      ]
    },

    {
      id: 3,
      name: "The Fractured Chromatic Network",
      difficulty: "Hard",
      theme: {
        skyTop: "#131e24",
        skyBottom: "#2a1f1b",
        canopy: "#182d28",
        vinePrimary: "#1d7a69",
        vineAccent: "#ffd166",
        flowerColors: ["#ff5ca8", "#ffd166", "#4af2ba"],
        platformTop: "#e6a84c",
        platformBody: "#2d262b",
        ambientGlow: "rgba(255, 209, 102, 0.14)",
        hasJungleCore: false
      },
      spawn: { x: 82, y: 485 },
      portal: { x: 1098, y: 310, r: 34 },
      tutorials: [
        "Interconnected Network: Moving String I pulls String II, and String II pulls String III. Tune in sequence I → II → III!",
        "Ratios 2:3 and 3:4 unlock the ancient ruins. Watch both camouflage predators!"
      ],
      platforms: [
        { id: "p_start", x: 35, y: 540, w: 170, h: 36, type: "solid" },
        { id: "c_1", x: 238, y: 512, w: 80, h: 24, type: "crumble" },
        { id: "m_slab1", x: 352, y: 482, w: 120, h: 24, type: "mechanism", active: false, label: "Ruin Slab I" },
        { id: "p_mid", x: 505, y: 452, w: 140, h: 36, type: "solid" },
        { id: "m_span2", x: 678, y: 418, w: 128, h: 24, type: "mechanism", active: false, label: "Vine Span II" },
        { id: "c_2", x: 838, y: 392, w: 74, h: 24, type: "crumble" },
        { id: "p_end", x: 942, y: 370, w: 222, h: 40, type: "solid" },
        { id: "m_gate3", x: 992, y: 240, w: 24, h: 130, type: "gate", active: false, label: "Ancient Gate" }
      ],
      strings: [
        {
          id: "s1",
          label: "String I",
          x1: 115,
          y1: 170,
          x2: 415,
          y2: 140,
          targetA: 2,
          targetB: 3,
          initialT: 0.78,
          tolerance: 0.022,
          baseColor: "#ffd166",
          accentColor: "#4af2ba",
          mechanismId: "m_slab1",
          requires: null,
          couplesTo: "s2",
          couplingFactor: 0.42,
          waveSpeed: 8.6
        },
        {
          id: "s2",
          label: "String II",
          x1: 445,
          y1: 195,
          x2: 765,
          y2: 155,
          targetA: 3,
          targetB: 4,
          initialT: 0.79,
          tolerance: 0.022,
          baseColor: "#4de3ff",
          accentColor: "#ffd166",
          mechanismId: "m_span2",
          requires: "s1",
          couplesTo: "s3",
          couplingFactor: -0.38,
          waveSpeed: 9.4
        },
        {
          id: "s3",
          label: "String III",
          x1: 805,
          y1: 160,
          x2: 1125,
          y2: 195,
          targetA: 2,
          targetB: 3,
          initialT: 0.19,
          tolerance: 0.022,
          baseColor: "#ff5ca8",
          accentColor: "#4de3ff",
          mechanismId: "m_gate3",
          requires: "s2",
          couplesTo: null,
          couplingFactor: 0,
          waveSpeed: 10.2
        }
      ],
      predators: [
        {
          id: "pred_l3_a",
          x: 420,
          y: 270,
          active: true,
          range: 250,
          angleDeg: 95,
          sweepDeg: 34,
          cycle: [3.1, 1.4, 2.0]
        },
        {
          id: "pred_l3_b",
          x: 860,
          y: 230,
          active: true,
          range: 240,
          angleDeg: 85,
          sweepDeg: 34,
          cycle: [2.4, 1.4, 2.0],
          phaseOffset: 2.2
        }
      ]
    },

    {
      id: 4,
      name: "The Predator's Final Symphony",
      difficulty: "Very Hard",
      theme: {
        skyTop: "#090817",
        skyBottom: "#230e2b",
        canopy: "#15122b",
        vinePrimary: "#2b5972",
        vineAccent: "#ff5ca8",
        flowerColors: ["#ff4d6d", "#ffd166", "#4de3ff"],
        platformTop: "#ff6ec7",
        platformBody: "#211635",
        ambientGlow: "rgba(255, 92, 168, 0.18)",
        hasJungleCore: true,
        corePos: { x: 600, y: 295 }
      },
      spawn: { x: 82, y: 495 },
      portal: { x: 1102, y: 300, r: 36 },
      tutorials: [
        "Final Symphony: Synchronize all four coupled strings (I → II → III → IV) using 1:2, 1:3, 2:3, and 3:4 to stabilize the Jungle Core!",
        "Three predators guard the Jungle Heart. Time your jumps across the 2-second crumbling tiles!"
      ],
      platforms: [
        { id: "p_start", x: 35, y: 550, w: 145, h: 36, type: "solid" },
        { id: "c_1", x: 205, y: 530, w: 72, h: 24, type: "crumble" },
        { id: "m_b1", x: 305, y: 505, w: 120, h: 24, type: "mechanism", active: false, label: "Core Bridge I" },
        { id: "c_2", x: 446, y: 480, w: 62, h: 24, type: "crumble" },
        { id: "m_b2", x: 526, y: 455, w: 148, h: 26, type: "mechanism", active: false, label: "Core Altar II" },
        { id: "c_3", x: 694, y: 430, w: 62, h: 24, type: "crumble" },
        { id: "m_b3", x: 774, y: 405, w: 118, h: 24, type: "mechanism", active: false, label: "Core Bridge III" },
        { id: "c_4", x: 910, y: 382, w: 58, h: 24, type: "crumble" },
        { id: "p_end", x: 985, y: 360, w: 185, h: 42, type: "solid" },
        { id: "m_gate4", x: 1015, y: 225, w: 24, h: 135, type: "gate", active: false, label: "Core Seal" }
      ],
      strings: [
        {
          id: "s1",
          label: "String I",
          x1: 75,
          y1: 155,
          x2: 335,
          y2: 125,
          targetA: 1,
          targetB: 2,
          initialT: 0.76,
          tolerance: 0.022,
          baseColor: "#4af2ba",
          accentColor: "#ffd166",
          mechanismId: "m_b1",
          requires: null,
          couplesTo: "s2",
          couplingFactor: 0.36,
          waveSpeed: 9.8
        },
        {
          id: "s2",
          label: "String II",
          x1: 365,
          y1: 185,
          x2: 605,
          y2: 135,
          targetA: 1,
          targetB: 3,
          initialT: 0.68,
          tolerance: 0.022,
          baseColor: "#4de3ff",
          accentColor: "#ff5ca8",
          mechanismId: "m_b2",
          requires: "s1",
          couplesTo: "s3",
          couplingFactor: -0.36,
          waveSpeed: 10.8
        },
        {
          id: "s3",
          label: "String III",
          x1: 635,
          y1: 135,
          x2: 875,
          y2: 185,
          targetA: 2,
          targetB: 3,
          initialT: 0.77,
          tolerance: 0.022,
          baseColor: "#ffd166",
          accentColor: "#c77dff",
          mechanismId: "m_b3",
          requires: "s2",
          couplesTo: "s4",
          couplingFactor: 0.36,
          waveSpeed: 11.6
        },
        {
          id: "s4",
          label: "String IV",
          x1: 905,
          y1: 125,
          x2: 1145,
          y2: 165,
          targetA: 3,
          targetB: 4,
          initialT: 0.17,
          tolerance: 0.022,
          baseColor: "#ff5ca8",
          accentColor: "#4af2ba",
          mechanismId: "m_gate4",
          requires: "s3",
          couplesTo: null,
          couplingFactor: 0,
          waveSpeed: 12.6
        }
      ],
      predators: [
        {
          id: "pred_l4_a",
          x: 270,
          y: 280,
          active: true,
          range: 255,
          angleDeg: 88,
          sweepDeg: 32,
          cycle: [2.7, 1.35, 1.9],
          phaseOffset: 0
        },
        {
          id: "pred_l4_b",
          x: 600,
          y: 215,
          active: true,
          range: 270,
          angleDeg: 90,
          sweepDeg: 34,
          cycle: [2.7, 1.35, 1.9],
          phaseOffset: 1.95
        },
        {
          id: "pred_l4_c",
          x: 925,
          y: 230,
          active: true,
          range: 235,
          angleDeg: 92,
          sweepDeg: 32,
          cycle: [2.7, 1.35, 1.9],
          phaseOffset: 3.9
        }
      ]
    }
  ];

  global.CHAMELEON_LEVELS = LEVELS;
})(window);
