# scan-zoom-lag
Ticket: 1-2
Done: Live Scan zoom no longer stutters on pinch/wheel; ×1/×2/×3 eases on the clip wrapper; pinch/wheel stay instant. Last push 87075e8.
Look: hall/scripts/scan/zoom-control.mjs, hall/scripts/13-scan.js, hall/styles/11-scan.css
Red: node hall/scripts/scan/zoom-control.test.mjs
Status: closed — better, not perfect; stop iterating zoom unless a new ticket names the leftover.
