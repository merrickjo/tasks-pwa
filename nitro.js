// nitro.js — NITRO Training, Daily 20-Min & Badminton Tracker tab for Notch.
// Load order: AFTER app.js, concursus.js, and poses.js.
// Uses global localISO(), apiFetch(), getConfig(), effectiveTheme(), toggleTheme(),
// modeIcon(), CONCURSUS, and window.NITRO_POSES.
//
// Storage:
//   notch-training-v1   — map YYYY-MM-DD -> day training/badminton/circuit log
//   notch-nitro-cfg-v1  — kit, rounds, showFigures, and today's active circuit draw

const NOTCH_NITRO = (() => {
  const LOG_KEY = "notch-training-v1";
  const CFG_KEY = "notch-nitro-cfg-v1";
  const BR_KEY = "nitro.brthwrk.v1";
  const RETENTION_DAYS = 120;

  const U = {
    SIDE: "per side", REPS: "reps", EACH: "each way",
    STEPS: "steps", BREATH: "breaths", HOLD: "sec hold",
  };

  const WARMUP = {
    W1: [
      { n: "90/90 hip switch", eq: "any", r: [5, 6, 8], u: U.SIDE, c: "Opens internal and external rotation so deep lunges have somewhere to go." },
      { n: "Deep squat ankle rock", eq: "any", r: [8, 10, 12], u: U.REPS, c: "Dorsiflexion is what lets the front knee travel over a low net reach." },
      { n: "Cossack rock", eq: "any", r: [6, 8, 10], u: U.SIDE, c: "Preps the lateral hip range you live in on defensive coverage." },
      { n: "World's greatest stretch", eq: "any", r: [4, 5, 6], u: U.SIDE, c: "Hip flexor and thoracic rotation in one shape — the overhead reach position." },
      { n: "Hip airplane", eq: "any", r: [5, 6, 8], u: U.SIDE, c: "Teaches the standing leg to control rotation before you load it." },
      { n: "Knee circles + ankle CARs", eq: "any", r: [6, 8, 10], u: U.EACH, c: "Wakes up the joints that absorb every lunge landing." },
    ],
    W2: [
      { n: "Bodyweight reverse lunge", eq: "any", r: [6, 8, 10], u: U.SIDE, c: "Rehearses the lunge-and-push-back pattern under no load." },
      { n: "Bodyweight lateral lunge", eq: "any", r: [6, 8, 10], u: U.SIDE, c: "Grooves the sideways push-off to the wide forehand." },
      { n: "Split-stance ankle bounce", eq: "any", r: [10, 12, 15], u: U.SIDE, c: "Builds the springy ankle you land split-steps on." },
      { n: "Skater step, no jump", eq: "any", r: [8, 10, 12], u: U.SIDE, c: "Grounded version of the lateral bound — direction change without impact." },
      { n: "Walking knee hug into lunge", eq: "any", r: [5, 6, 8], u: U.SIDE, c: "Length through the hip flexor, then immediately load it." },
      { n: "A-march into split step", eq: "any", r: [8, 10, 12], u: U.REPS, c: "Ties the rhythm of a split step to a loaded stance." },
    ],
    W3: [
      { n: "TRX Y-T-W pull", eq: "trx", r: [5, 6, 8], u: U.EACH, c: "Switches the scapular stabilisers on before anything goes overhead." },
      { n: "Kettlebell halo", eq: "kb", r: [5, 6, 8], u: U.EACH, c: "Warms the shoulder girdle through a full circle under light load." },
      { n: "Kettlebell around-the-world", eq: "kb", r: [6, 8, 10], u: U.EACH, c: "Grip, forearm and shoulder in one continuous path." },
      { n: "Prone Y-T-W", eq: "bw", r: [6, 8, 10], u: U.EACH, c: "Lower trap and rear delt activation with nothing but the floor." },
      { n: "Wall slide", eq: "any", r: [8, 10, 12], u: U.REPS, c: "Trains overhead reach without the ribs flaring — the clean smash position." },
      { n: "Scapular push-up", eq: "any", r: [10, 12, 15], u: U.REPS, c: "Teaches the shoulder blade to move on the ribcage, not lock to it." },
      { n: "Shoulder CARs", eq: "any", r: [4, 5, 6], u: U.EACH, c: "Full-range circle to check the racket shoulder before loading it." },
    ],
  };

  const POOL = {
    A1: [
      { n: "KB goblet reverse lunge", eq: "kb", r: [6, 8, 10], u: U.SIDE, c: "The lunge-and-push-back the net kill demands, loaded." },
      { n: "KB goblet split squat", eq: "kb", r: [6, 8, 10], u: U.SIDE, c: "Single-leg strength in the deep position you finish a drop shot in." },
      { n: "KB front-rack step-back lunge", eq: "kb", r: [6, 8, 10], u: U.SIDE, c: "Load in front forces an upright torso, like a high net reach." },
      { n: "KB goblet squat, 3-second lower", eq: "kb", r: [8, 10, 12], u: U.REPS, c: "Eccentric strength — the brake you need when you land off a jump." },
      { n: "KB goblet curtsy lunge", eq: "kb", r: [6, 8, 10], u: U.SIDE, c: "Trains the crossover step into the backhand rear corner." },
      { n: "TRX-assisted pistol squat", eq: "trx", r: [5, 6, 8], u: U.SIDE, c: "One-leg control for landings you only get one foot down on." },
      { n: "TRX lunge, rear foot in strap", eq: "trx", r: [6, 8, 10], u: U.SIDE, c: "Unstable back foot makes the front hip do the whole job." },
      { n: "KB suitcase reverse lunge", eq: "kb", r: [6, 8, 10], u: U.SIDE, c: "One-sided load — the trunk resists tipping while the leg works." },
      { n: "Reverse lunge", eq: "bw", r: [10, 12, 15], u: U.SIDE, c: "The base lunge pattern: step, absorb, drive back to centre." },
      { n: "Split squat, 2-second pause", eq: "bw", r: [8, 10, 12], u: U.SIDE, c: "Owns the bottom position instead of bouncing out of it." },
      { n: "Bulgarian split squat", eq: "bw", r: [8, 10, 12], u: U.SIDE, c: "Deepest single-leg range you can reach without gear." },
      { n: "Tempo squat, 3-second lower", eq: "bw", r: [10, 12, 15], u: U.REPS, c: "Builds the deceleration strength that saves the knee on landing." },
      { n: "Step-up onto a chair", eq: "bw", r: [8, 10, 12], u: U.SIDE, c: "Concentric single-leg drive, the push out of a deep lunge." },
      { n: "Curtsy lunge", eq: "bw", r: [8, 10, 12], u: U.SIDE, c: "Crossover pattern for the backhand corner scramble." },
      { n: "Assisted pistol squat", eq: "bw", r: [5, 6, 8], u: U.SIDE, c: "Hold a doorframe and own the deepest single-leg position you have." },
      { n: "Walking lunge", eq: "bw", r: [10, 12, 14], u: U.SIDE, c: "Continuous lunging under fatigue, like a long rally." },
      { n: "DB goblet reverse lunge", eq: "gym", r: [6, 8, 10], u: U.SIDE, c: "Dumbbell at the chest. The lunge-and-push-back the net kill demands, loaded." },
      { n: "DB split squat", eq: "gym", r: [6, 8, 10], u: U.SIDE, c: "Dumbbell in each hand. Strength in the deep position you finish a drop shot in." },
      { n: "DB Bulgarian split squat, rear foot on bench", eq: "gym", r: [6, 8, 10], u: U.SIDE, c: "Back foot on the bench so the front hip does the whole job." },
      { n: "DB goblet squat, 3-second lower", eq: "gym", r: [8, 10, 12], u: U.REPS, c: "Eccentric strength — the brake you need when you land off a jump." },
      { n: "DB step-up onto bench", eq: "gym", r: [6, 8, 10], u: U.SIDE, c: "Single-leg drive, the push out of a deep lunge. Step down slowly." },
      { n: "DB walking lunge", eq: "gym", r: [8, 10, 12], u: U.SIDE, c: "Continuous lunging under load, like a long rally." },
    ],
    A2: [
      { n: "TRX row", eq: "trx", r: [8, 10, 12], u: U.REPS, c: "Mid-back and rear shoulder — the brake on every overhead swing." },
      { n: "TRX wide row", eq: "trx", r: [8, 10, 12], u: U.REPS, c: "Biases the rear delts that decelerate a smash." },
      { n: "TRX single-arm row", eq: "trx", r: [6, 8, 10], u: U.SIDE, c: "Matches badminton's one-sided pulling demand." },
      { n: "TRX row, feet elevated", eq: "trx", r: [6, 8, 10], u: U.REPS, c: "Same pattern, heavier — build the pull, not just maintain it." },
      { n: "KB bent-over row", eq: "kb", r: [8, 10, 12], u: U.SIDE, c: "Loaded pull with the hinge held — back strength under position." },
      { n: "KB gorilla row", eq: "kb", r: [6, 8, 10], u: U.SIDE, c: "Alternating pull with an anti-rotation cost on every rep." },
      { n: "KB high-elbow row", eq: "kb", r: [8, 10, 12], u: U.SIDE, c: "Pulls into the rear delt rather than the lat — the balancing muscle." },
      { n: "Inverted row under a table", eq: "bw", r: [8, 10, 12], u: U.REPS, c: "The one real horizontal pull you can get with no kit." },
      { n: "Towel row on a door handle", eq: "bw", r: [10, 12, 15], u: U.REPS, c: "Loads the mid-back and the grip at the same time." },
      { n: "Reverse snow angel", eq: "bw", r: [10, 12, 15], u: U.REPS, c: "Rear shoulder and mid-back through full range, floor only." },
      { n: "Prone swimmer pull", eq: "bw", r: [10, 12, 15], u: U.REPS, c: "Pulls the shoulder blades down and back against gravity." },
      { n: "Prone W hold-and-pull", eq: "bw", r: [10, 12, 15], u: U.REPS, c: "Short-range rear delt work that keeps the racket shoulder honest." },
      { n: "Seated row machine", eq: "gym", r: [8, 10, 12], u: U.REPS, c: "Chest on the pad, pull the elbows back. The brake on every overhead swing." },
      { n: "Seated row machine, single arm", eq: "gym", r: [8, 10, 12], u: U.SIDE, c: "One handle at a time — matches badminton's one-sided pulling demand." },
      { n: "Standing cable row", eq: "gym", r: [8, 10, 12], u: U.REPS, c: "Pulley at chest height. The trunk has to hold still while the back pulls." },
      { n: "Cable lat pulldown, kneeling", eq: "gym", r: [8, 10, 12], u: U.REPS, c: "Kneel under the high bar, pull to the collarbone. Lats power the smash and the clear." },
      { n: "DB one-arm row, hand on bench", eq: "gym", r: [8, 10, 12], u: U.SIDE, c: "Loaded pull with the hinge held — back strength under position." },
      { n: "Chest-supported DB row, incline bench", eq: "gym", r: [8, 10, 12], u: U.REPS, c: "Chest on the incline pad so the mid-back works and the lower back rests." },
    ],
    B1: [
      { n: "KB swing", eq: "kb", r: [12, 15, 20], u: U.REPS, c: "Hip snap — the same extension that powers a jump smash." },
      { n: "KB single-arm swing", eq: "kb", r: [8, 10, 12], u: U.SIDE, c: "Power through one hip, like taking off from the backhand corner." },
      { n: "KB high pull", eq: "kb", r: [8, 10, 12], u: U.REPS, c: "Fast triple extension finishing upward, close to a jump." },
      { n: "KB clean", eq: "kb", r: [5, 6, 8], u: U.SIDE, c: "Explosive hinge into a catch — produce force, then absorb it." },
      { n: "KB snatch", eq: "kb", r: [5, 6, 8], u: U.SIDE, c: "Top-end hip power finishing overhead, the full smash chain." },
      { n: "KB Romanian deadlift", eq: "kb", r: [8, 10, 12], u: U.REPS, c: "Hamstring and glute strength that lets you jump again on rep twenty." },
      { n: "KB single-leg RDL", eq: "kb", r: [6, 8, 10], u: U.SIDE, c: "The exact balance demand of landing on one foot in the rear court." },
      { n: "TRX hamstring curl", eq: "trx", r: [8, 10, 12], u: U.REPS, c: "Posterior chain across the knee — landing control, not just power." },
      { n: "Squat jump", eq: "bw", r: [8, 10, 12], u: U.REPS, c: "Raw vertical output for the jump smash." },
      { n: "Split jump", eq: "bw", r: [6, 8, 10], u: U.SIDE, c: "Alternating takeoff, like scrambling out of the rear corner." },
      { n: "Broad jump, walk back", eq: "bw", r: [5, 6, 8], u: U.REPS, c: "Horizontal power — the lunge to the net starts here." },
      { n: "Pogo hop", eq: "bw", r: [20, 25, 30], u: U.REPS, c: "Ankle stiffness for repeated push-offs with no knee bend." },
      { n: "Single-leg glute bridge", eq: "bw", r: [10, 12, 15], u: U.SIDE, c: "Hip extension strength without needing load." },
      { n: "Nordic curl negative", eq: "bw", r: [4, 5, 6], u: U.REPS, c: "Hardest hamstring brake you can train — protects the landing leg." },
      { n: "Single-leg hinge, arms overhead", eq: "bw", r: [8, 10, 12], u: U.SIDE, c: "Balance and hamstring length in the reaching position." },
      { n: "Tuck jump", eq: "bw", r: [6, 8, 10], u: U.REPS, c: "Fast ground contact — get off the floor and back on guard." },
      { n: "45° back extension", eq: "gym", r: [10, 12, 15], u: U.REPS, c: "Hinge at the hip, not the lower back. Glutes and hamstrings that let you jump again late in a rally." },
      { n: "45° back extension, single leg", eq: "gym", r: [6, 8, 10], u: U.SIDE, c: "One ankle under the roller — the landing leg has to do it alone." },
      { n: "DB Romanian deadlift", eq: "gym", r: [8, 10, 12], u: U.REPS, c: "Hamstring and glute strength behind every push-off." },
      { n: "DB single-leg RDL", eq: "gym", r: [6, 8, 10], u: U.SIDE, c: "The exact balance demand of landing on one foot in the rear court." },
      { n: "Cable pull-through", eq: "gym", r: [10, 12, 15], u: U.REPS, c: "Low pulley behind you, rope between the legs. Snap the hips through like a jump take-off." },
      { n: "DB squat jump", eq: "gym", r: [5, 6, 8], u: U.REPS, c: "Light dumbbells only. Vertical power for the jump smash — land soft." },
    ],
    B2: [
      { n: "TRX Y-fly", eq: "trx", r: [8, 10, 12], u: U.REPS, c: "Lower trap and cuff — the pair that protect a smashing shoulder." },
      { n: "TRX face pull", eq: "trx", r: [10, 12, 15], u: U.REPS, c: "External rotation under tension, the anti-impingement rep." },
      { n: "TRX T-fly", eq: "trx", r: [8, 10, 12], u: U.REPS, c: "Keeps the shoulder blade set when the arm goes overhead." },
      { n: "TRX I-Y-T complex", eq: "trx", r: [5, 6, 8], u: U.EACH, c: "Sweeps the whole scapular range in one set." },
      { n: "KB bottoms-up press, half kneeling", eq: "kb", r: [5, 6, 8], u: U.SIDE, c: "Forces the cuff to stabilise a wobbling load overhead." },
      { n: "KB half-kneeling overhead press", eq: "kb", r: [6, 8, 10], u: U.SIDE, c: "Overhead strength with no room to arch the lower back." },
      { n: "KB armbar", eq: "kb", r: [4, 5, 6], u: U.BREATH, c: "Loaded shoulder stability at end range, held and breathed through." },
      { n: "KB waiter carry", eq: "kb", r: [20, 25, 30], u: U.STEPS, c: "Overhead position under fatigue, exactly where injuries start." },
      { n: "Prone Y-T-W", eq: "bw", r: [8, 10, 12], u: U.EACH, c: "Full scapular sweep, no equipment, no excuse to skip it." },
      { n: "Scapular push-up", eq: "bw", r: [12, 15, 18], u: U.REPS, c: "Serratus control — the muscle that lets the blade rotate up." },
      { n: "Wall slide with lift-off", eq: "bw", r: [8, 10, 12], u: U.REPS, c: "Overhead reach without rib flare, then a second of pure lower trap." },
      { n: "Side-lying external rotation", eq: "bw", r: [12, 15, 18], u: U.SIDE, c: "Direct cuff work — small, boring, and the reason shoulders last." },
      { n: "Prone external rotation, elbows at 90", eq: "bw", r: [10, 12, 15], u: U.REPS, c: "Trains the cocking position of the smash under control." },
      { n: "Pike push-up", eq: "bw", r: [6, 8, 10], u: U.REPS, c: "Overhead pressing strength with bodyweight only." },
      { n: "Rear delt fly machine", eq: "gym", r: [10, 12, 15], u: U.REPS, c: "Face the pad on the fly machine and open the arms back. The muscle that decelerates a smash." },
      { n: "Cable face pull", eq: "gym", r: [10, 12, 15], u: U.REPS, c: "Pulley at face height, elbows high. External rotation under tension, the anti-impingement rep." },
      { n: "Side-lying DB external rotation, on bench", eq: "gym", r: [10, 12, 15], u: U.SIDE, c: "Lightest dumbbell on the rack. Direct cuff work — the reason shoulders last." },
      { n: "Shoulder press machine", eq: "gym", r: [8, 10, 12], u: U.REPS, c: "Overhead strength on a fixed path. Stop short of a pinch at the top." },
      { n: "Half-kneeling DB overhead press", eq: "gym", r: [6, 8, 10], u: U.SIDE, c: "Overhead strength with no room to arch the lower back." },
      { n: "Prone DB Y-raise, incline bench", eq: "gym", r: [8, 10, 12], u: U.REPS, c: "Chest on the incline pad, light dumbbells. Lower trap — keeps the blade set when the arm goes overhead." },
    ],
    C1: [
      { n: "KB lateral lunge", eq: "kb", r: [6, 8, 10], u: U.SIDE, c: "Side-to-side coverage and the push back to base, loaded." },
      { n: "KB goblet Cossack squat", eq: "kb", r: [5, 6, 8], u: U.SIDE, c: "Deepest lateral range for a wide defensive reach." },
      { n: "KB lateral step-up", eq: "kb", r: [8, 10, 12], u: U.SIDE, c: "Sideways drive out of a low position." },
      { n: "KB suitcase lateral march", eq: "kb", r: [10, 12, 15], u: U.SIDE, c: "Loaded on one side while moving sideways — the real court demand." },
      { n: "KB skater step, no jump", eq: "kb", r: [8, 10, 12], u: U.SIDE, c: "The lateral push-off pattern, grounded and loaded." },
      { n: "TRX lateral lunge", eq: "trx", r: [8, 10, 12], u: U.SIDE, c: "Assisted depth so the hip can reach further than it could alone." },
      { n: "TRX crossing balance lunge", eq: "trx", r: [8, 10, 12], u: U.SIDE, c: "Rotation and lateral load together, like chasing a cross-court drop." },
      { n: "Lateral lunge", eq: "bw", r: [10, 12, 15], u: U.SIDE, c: "The sideways step and recovery, unloaded and fast." },
      { n: "Cossack squat", eq: "bw", r: [6, 8, 10], u: U.SIDE, c: "Deep lateral range — where wide defensive digs happen." },
      { n: "Skater bound", eq: "bw", r: [8, 10, 12], u: U.SIDE, c: "Explosive sideways push-off with a landing to control." },
      { n: "Lateral bound to stick", eq: "bw", r: [6, 8, 10], u: U.SIDE, c: "Land and hold — the ability to stop is what lets you change direction." },
      { n: "Lateral shuffle, three steps to stop", eq: "bw", r: [8, 10, 12], u: U.SIDE, c: "Court footwork with a deliberate brake at the end." },
      { n: "Lateral step-over", eq: "bw", r: [12, 15, 18], u: U.SIDE, c: "Quick feet across the body, the mid-court adjustment step." },
      { n: "Lateral crawl", eq: "bw", r: [10, 12, 15], u: U.SIDE, c: "Hip and shoulder working sideways together under tension." },
      { n: "DB lateral lunge", eq: "gym", r: [6, 8, 10], u: U.SIDE, c: "Side-to-side coverage and the push back to base, loaded." },
      { n: "DB goblet Cossack squat", eq: "gym", r: [5, 6, 8], u: U.SIDE, c: "Deepest lateral range for a wide defensive reach." },
      { n: "DB lateral step-up onto bench", eq: "gym", r: [8, 10, 12], u: U.SIDE, c: "Stand side-on to the bench. Sideways drive out of a low position." },
      { n: "DB suitcase lateral march", eq: "gym", r: [10, 12, 15], u: U.SIDE, c: "Loaded on one side while moving sideways — the real court demand." },
      { n: "DB skater step, no jump", eq: "gym", r: [8, 10, 12], u: U.SIDE, c: "The lateral push-off pattern, grounded and loaded." },
    ],
    C2: [
      { n: "KB half-kneeling woodchop", eq: "kb", r: [8, 10, 12], u: U.SIDE, c: "Rotational core that carries hip power into the racket head." },
      { n: "KB half-kneeling reverse chop", eq: "kb", r: [8, 10, 12], u: U.SIDE, c: "Low-to-high line of an underarm clear from the net." },
      { n: "KB windmill", eq: "kb", r: [4, 5, 6], u: U.SIDE, c: "Rotation and overhead stability in the same rep." },
      { n: "KB suitcase carry", eq: "kb", r: [20, 25, 30], u: U.STEPS, c: "Resists side bend, the same cost as a one-handed stretch reach." },
      { n: "KB Russian twist", eq: "kb", r: [8, 10, 12], u: U.SIDE, c: "Loaded trunk rotation through a controlled arc." },
      { n: "TRX Pallof press", eq: "trx", r: [8, 10, 12], u: U.SIDE, c: "Anti-rotation — stops the trunk leaking the power the hips made." },
      { n: "TRX body saw", eq: "trx", r: [8, 10, 12], u: U.REPS, c: "Anti-extension for the arched position a jump smash puts you in." },
      { n: "TRX fallout", eq: "trx", r: [6, 8, 10], u: U.REPS, c: "Protects the lower back when the arm reaches overhead and behind." },
      { n: "Half-kneeling anti-rotation reach", eq: "bw", r: [8, 10, 12], u: U.SIDE, c: "Holds the trunk still while the arm travels — the transfer test." },
      { n: "Dead bug", eq: "bw", r: [8, 10, 12], u: U.SIDE, c: "Ribs down, back flat, limbs moving — the base of every rotation." },
      { n: "Side plank with top-leg lift", eq: "bw", r: [8, 10, 12], u: U.SIDE, c: "Lateral trunk and hip, the anti-side-bend of a wide lunge." },
      { n: "Side plank thread the needle", eq: "bw", r: [8, 10, 12], u: U.SIDE, c: "Rotation through a braced trunk instead of a loose one." },
      { n: "Hollow body rock", eq: "bw", r: [12, 15, 20], u: U.REPS, c: "Anti-extension endurance for the overhead position." },
      { n: "Bird dog with a 2-second hold", eq: "bw", r: [8, 10, 12], u: U.SIDE, c: "Opposite limbs, still spine — the pattern behind every stroke." },
      { n: "Plank shoulder tap", eq: "bw", r: [10, 12, 15], u: U.SIDE, c: "Anti-rotation under an unstable base." },
      { n: "Slow bicycle crunch", eq: "bw", r: [10, 12, 15], u: U.SIDE, c: "Rotation with the hips involved, not just the ribs." },
      { n: "Rotary torso machine", eq: "gym", r: [8, 10, 12], u: U.SIDE, c: "Light pin, slow turn, ribs stay tall. Rotation that carries hip power into the racket head." },
      { n: "Cable woodchop, high to low", eq: "gym", r: [8, 10, 12], u: U.SIDE, c: "Pulley high. The diagonal line of a smash, driven from the hips." },
      { n: "Cable reverse chop, low to high", eq: "gym", r: [8, 10, 12], u: U.SIDE, c: "Pulley low. The low-to-high line of an underarm clear from the net." },
      { n: "Cable Pallof press", eq: "gym", r: [8, 10, 12], u: U.SIDE, c: "Side-on to the pulley, press straight out. Stops the trunk leaking the power the hips made." },
      { n: "DB suitcase carry", eq: "gym", r: [20, 25, 30], u: U.STEPS, c: "Resists side bend, the same cost as a one-handed stretch reach." },
    ],
  };

  const BLOCK_META = {
    A: { letter: "A", theme: "Lunge + pull" },
    B: { letter: "B", theme: "Hip power + shoulder" },
    C: { letter: "C", theme: "Lateral + rotation" },
  };

  const KIT_ORDER = ["trx", "kb", "bw", "gym"];
  const KIT_NAME = { trx: "TRX", kb: "KB", bw: "BW", gym: "GYM" };
  const MODES_20M = [
    { id: "nitro", label: "NITRO" },
    { id: "zone2", label: "Zone 2" },
    { id: "walk", label: "Walk" },
    { id: "mobility", label: "Mobility" },
  ];
  const MINS_20M = [20, 30, 40];
  const BD_VENUES = ["Golden Star", "Meruya", "Other"];
  const BD_DURS = [60, 90, 120];
  const BD_LEVELS = ["Easy", "Match", "Hard"];
  const BD_PROTOCOLS = [
    ["protein", "30–40g protein within 2h"],
    ["hydration", "Electrolytes + 0.75–1L/hr water"],
    ["noDessert", "No \"earned it\" dessert"],
  ];

  // Brthwrk patterns (ported from nitro-fitness/brthwrk.js)
  const BR_PATTERNS = {
    res: {
      name: "Resonance",
      recipe: "4 in · 6 out — six breaths a minute",
      use: "Focus and steady calm: before a match, before deep work, as a daily practice.",
      why: "Breathing near six a minute with the exhale longer than the inhale raises heart-rate variability — during, right after, and across weeks. The long exhale is what does it; holds add nothing.",
      grade: "Strong",
      src: "Meta-analysis: Laborde et al. 2022 · Exhale ratio: Laborde et al. 2021",
      phases: [
        { label: "In", cue: "Through the nose · belly first", s: 4, buzz: [60] },
        { label: "Out", cue: "Slow and even · let it run long", s: 6, buzz: [200] },
      ],
      lengths: [
        { id: "3m", label: "3 min", sec: 180 },
        { id: "5m", label: "5 min", sec: 300 },
        { id: "10m", label: "10 min", sec: 600 },
      ],
    },
    sigh: {
      name: "Cyclic sigh",
      recipe: "In · top up · long out",
      use: "Fast calm-down: three sighs when you need it now, five minutes as a daily practice.",
      why: "Two inhales through the nose, then a long, full exhale through the mouth. Five minutes a day lifted mood and slowed resting breathing more than mindfulness meditation or box breathing.",
      grade: "Moderate",
      src: "Randomized trial: Balban et al. 2023, Cell Reports Medicine",
      phases: [
        { label: "In", cue: "Nose · fill most of the way", s: 2, buzz: [60] },
        { label: "Top up", cue: "Nose · one short sip more", s: 1, buzz: [30, 60, 30] },
        { label: "Out", cue: "Mouth · long, all the way empty", s: 6, buzz: [200] },
      ],
      lengths: [
        { id: "3x", label: "3 sighs", cycles: 3 },
        { id: "1m", label: "1 min", sec: 60 },
        { id: "5m", label: "5 min", sec: 300 },
      ],
    },
  };

  let root = null;
  let subView = "circuit"; // "circuit" | "brthwrk" | "history"
  let selectedDate = null;
  let syncInFlight = false;
  let brRun = null;
  let brWakeLock = null;
  let brDoneCount = 0;

  // ---------- Date helpers (local-only, matching app.js) ----------
  function shiftISO(iso, delta) {
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(y, m - 1, d + delta);
    return localISO(dt);
  }
  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  function dayShort(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return DOW[new Date(y, m - 1, d).getDay()];
  }
  function dayLabel(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    return d + " " + dt.toLocaleDateString("en-US", { month: "short" });
  }

  // ---------- Config + Active Session ----------
  function normKit(list) {
    const k = KIT_ORDER.filter((x) => Array.isArray(list) && list.includes(x));
    if (!k.length) return ["trx", "kb"];
    return k.includes("gym") ? ["gym"] : k;
  }

  function defaultDay(date) {
    return {
      date,
      daily20: false,
      daily20Mode: "nitro",
      daily20Min: 20,
      badminton: false,
      bdVenue: "Golden Star",
      bdDur: 90,
      bdLevel: "Match",
      bdChecks: { protein: false, hydration: false, noDessert: false },
      circuit: null, // { code, kit, rounds, done, completedAt }
      at: new Date(0).toISOString(),
    };
  }

  function loadCfg() {
    const base = { kit: ["trx", "kb"], rounds: 3, showFigures: true, session: null };
    try {
      const raw = JSON.parse(localStorage.getItem(CFG_KEY) || "null");
      if (raw && typeof raw === "object") {
        if (Array.isArray(raw.kit)) base.kit = normKit(raw.kit);
        if ([2, 3, 4].includes(raw.rounds)) base.rounds = raw.rounds;
        if (typeof raw.showFigures === "boolean") base.showFigures = raw.showFigures;
        if (raw.session && raw.session.date === localISO()) base.session = raw.session;
      }
    } catch {}
    return base;
  }
  function saveCfg(cfg) {
    try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch {}
  }

  function loadLogs() {
    try {
      const raw = JSON.parse(localStorage.getItem(LOG_KEY) || "{}");
      return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    } catch { return {}; }
  }
  function saveLogs(logs) {
    const cutoff = shiftISO(localISO(), -RETENTION_DAYS);
    const pruned = {};
    for (const [k, v] of Object.entries(logs)) {
      if (k >= cutoff && v && typeof v === "object") pruned[k] = v;
    }
    try { localStorage.setItem(LOG_KEY, JSON.stringify(pruned)); } catch {}
  }
  function getDay(date) {
    const logs = loadLogs();
    const base = defaultDay(date);
    const cur = logs[date];
    if (!cur) return base;
    return {
      ...base,
      ...cur,
      date,
      bdChecks: { ...base.bdChecks, ...(cur.bdChecks || {}) },
    };
  }
  function updateDay(date, mutator) {
    const logs = loadLogs();
    const next = mutator(getDay(date));
    next.date = date;
    next.at = new Date().toISOString();
    logs[date] = next;
    saveLogs(logs);
    pushDayRemote(date, next);
    render();
    return next;
  }

  // ---------- Remote D1 Sync (graceful no-op if offline or Worker not updated) ----------
  async function pushDayRemote(date, dayObj) {
    if (typeof getConfig !== "function" || !getConfig() || typeof apiFetch !== "function") return;
    try {
      await apiFetch("/api/training", {
        method: "PUT",
        body: JSON.stringify({ days: { [date]: dayObj } }),
      });
    } catch { /* offline or worker v13 not deployed yet — local cache stays intact */ }
  }

  async function syncRemote() {
    if (syncInFlight || typeof getConfig !== "function" || !getConfig() || typeof apiFetch !== "function") return;
    syncInFlight = true;
    try {
      const to = localISO();
      const from = shiftISO(to, -35);
      const res = await apiFetch(`/api/training?from=${from}&to=${to}`);
      const remote = (res && res.days) || {};
      const logs = loadLogs();
      let changed = false;
      for (const [date, r] of Object.entries(remote)) {
        if (!r || typeof r !== "object") continue;
        const l = logs[date];
        if (!l || (r.at && (!l.at || r.at > l.at))) {
          logs[date] = { ...defaultDay(date), ...r, date };
          changed = true;
        }
      }
      // Push any newer local entries in the last 35 days
      const toPush = {};
      for (const [date, l] of Object.entries(logs)) {
        if (date >= from && date <= to && l.at && l.at > new Date(0).toISOString()) {
          const r = remote[date];
          if (!r || !r.at || l.at > r.at) toPush[date] = l;
        }
      }
      if (changed) saveLogs(logs);
      if (Object.keys(toPush).length) {
        apiFetch("/api/training", { method: "PUT", body: JSON.stringify({ days: toPush }) }).catch(() => {});
      }
      if (changed && root) render();
    } catch { /* silent fallback */ }
    finally { syncInFlight = false; }
  }

  // ---------- NITRO Circuit Generator ----------
  function fits(mv, kit) { return mv.eq === "any" || kit.includes(mv.eq); }
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  function pickBalanced(list) {
    const groups = {};
    list.forEach((m) => { (groups[m.eq] = groups[m.eq] || []).push(m); });
    const keys = Object.keys(groups);
    return pick(groups[pick(keys)]);
  }
  function drawMove(pool, kit, avoidName, used) {
    const eligible = pool.filter((m) => fits(m, kit));
    const unused = eligible.filter((m) => !used.has(m.n));
    const base = unused.length ? unused : eligible;
    const fresh = base.filter((m) => m.n !== avoidName);
    const mv = pickBalanced(fresh.length ? fresh : base);
    used.add(mv.n);
    return { n: mv.n, c: mv.c, u: mv.u, reps: pick(mv.r), eq: mv.eq };
  }
  function makeCode() {
    const a = "ACDEFHJKLMNPRTUVWXY349";
    let s = "";
    for (let i = 0; i < 4; i++) s += a[Math.floor(Math.random() * a.length)];
    return s;
  }

  function makeSession(cfg, prev) {
    const used = new Set();
    const warm = {};
    const work = {};
    ["W1", "W2", "W3"].forEach((k) => {
      warm[k] = drawMove(WARMUP[k], cfg.kit, prev?.warm?.[k]?.n, used);
    });
    ["A1", "A2", "B1", "B2", "C1", "C2"].forEach((k) => {
      work[k] = drawMove(POOL[k], cfg.kit, prev?.work?.[k]?.n, used);
    });
    return {
      date: localISO(),
      code: makeCode(),
      kit: [...cfg.kit],
      rounds: cfg.rounds,
      warm,
      work,
      warmDone: { W1: false, W2: false, W3: false },
      moveDone: { A1: false, A2: false, B1: false, B2: false, C1: false, C2: false },
      roundDone: {
        A: Array(cfg.rounds).fill(false),
        B: Array(cfg.rounds).fill(false),
        C: Array(cfg.rounds).fill(false),
      },
    };
  }

  function ensureSession(cfg) {
    if (cfg.session && cfg.session.date === localISO() && cfg.session.warm && cfg.session.work) {
      // Ensure roundDone arrays match cfg.rounds
      ["A", "B", "C"].forEach((L) => {
        const cur = cfg.session.roundDone?.[L] || [];
        if (cur.length !== cfg.rounds) {
          cfg.session.roundDone = cfg.session.roundDone || {};
          cfg.session.roundDone[L] = Array.from({ length: cfg.rounds }, (_, i) => !!cur[i]);
        }
      });
      cfg.session.rounds = cfg.rounds;
      return cfg.session;
    }
    cfg.session = makeSession(cfg, null);
    saveCfg(cfg);
    return cfg.session;
  }

  function rerollAll() {
    const cfg = loadCfg();
    cfg.session = makeSession(cfg, cfg.session);
    saveCfg(cfg);
    render();
  }

  function swapBlock(letter) {
    const cfg = loadCfg();
    const ses = ensureSession(cfg);
    const slots = [letter + "1", letter + "2"];
    const used = new Set();
    Object.values(ses.warm).forEach((m) => m && used.add(m.n));
    Object.entries(ses.work).forEach(([k, m]) => { if (!slots.includes(k) && m) used.add(m.n); });
    slots.forEach((k) => {
      ses.work[k] = drawMove(POOL[k], cfg.kit, ses.work[k]?.n, used);
      ses.moveDone[k] = false;
    });
    ses.roundDone[letter] = Array(cfg.rounds).fill(false);
    saveCfg(cfg);
    render();
  }

  function toggleWarm(slot) {
    const cfg = loadCfg();
    const ses = ensureSession(cfg);
    ses.warmDone[slot] = !ses.warmDone[slot];
    saveCfg(cfg);
    render();
  }

  function toggleMove(slot) {
    const cfg = loadCfg();
    const ses = ensureSession(cfg);
    ses.moveDone[slot] = !ses.moveDone[slot];
    saveCfg(cfg);
    render();
  }

  function toggleRound(letter, idx) {
    const cfg = loadCfg();
    const ses = ensureSession(cfg);
    const arr = ses.roundDone[letter];
    arr[idx] = !arr[idx];
    // When all rounds of a block are done, check its two moves too
    const allBlock = arr.every(Boolean);
    ses.moveDone[letter + "1"] = allBlock;
    ses.moveDone[letter + "2"] = allBlock;
    saveCfg(cfg);
    // Auto-log session if all 3 blocks finished all rounds
    const allDone = ["A", "B", "C"].every((L) => ses.roundDone[L].every(Boolean));
    if (allDone) {
      logCircuitDone(ses, true);
      return;
    }
    render();
  }

  function logCircuitDone(ses, forceOn) {
    const today = localISO();
    updateDay(today, (d) => {
      const nextDone = forceOn !== undefined ? forceOn : !(d.circuit && d.circuit.done);
      d.circuit = nextDone
        ? { code: ses.code, kit: [...ses.kit], rounds: ses.rounds, done: true, completedAt: new Date().toISOString() }
        : { code: ses.code, kit: [...ses.kit], rounds: ses.rounds, done: false, completedAt: null };
      if (nextDone && !d.daily20) {
        d.daily20 = true;
        d.daily20Mode = "nitro";
        if (d.daily20Min < 20) d.daily20Min = 20;
      }
      return d;
    });
  }

  // ---------- Brthwrk state + timer ----------
  function loadBr() {
    const st = { pat: "res", len: { res: "5m", sigh: "5m" }, buzz: true };
    try {
      const s = JSON.parse(localStorage.getItem(BR_KEY) || "null");
      if (s) {
        if (BR_PATTERNS[s.pat]) st.pat = s.pat;
        ["res", "sigh"].forEach((p) => {
          if (s.len && BR_PATTERNS[p].lengths.some((l) => l.id === s.len[p])) st.len[p] = s.len[p];
        });
        if (typeof s.buzz === "boolean") st.buzz = s.buzz;
      }
    } catch {}
    return st;
  }
  function saveBr(st) {
    try { localStorage.setItem(BR_KEY, JSON.stringify(st)); } catch {}
  }
  const brCycleLen = (p) => p.phases.reduce((a, ph) => a + ph.s, 0);
  const brCyclesFor = (p, l) => l.cycles || Math.max(1, Math.round(l.sec / brCycleLen(p)));
  const mmss = (sec) => {
    sec = Math.max(0, Math.round(sec));
    return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
  };
  function brBuzz(on, pat) {
    if (on && navigator.vibrate) { try { navigator.vibrate(pat); } catch {} }
  }
  async function brLock() {
    try { if ("wakeLock" in navigator) brWakeLock = await navigator.wakeLock.request("screen"); } catch { brWakeLock = null; }
  }
  function brUnlock() {
    try { if (brWakeLock) brWakeLock.release(); } catch {}
    brWakeLock = null;
  }
  function brStop(done) {
    if (brRun) clearInterval(brRun.timer);
    brRun = null;
    brDoneCount = done || 0;
    brUnlock();
    if (subView === "brthwrk") render();
  }
  function brTick() {
    if (!brRun || !root || subView !== "brthwrk") return;
    const st = loadBr();
    const p = BR_PATTERNS[st.pat];
    const elapsed = (Date.now() - brRun.t0) / 1000;
    const total = brRun.cycles * brRun.cycleLen;
    if (elapsed >= total) {
      brBuzz(st.buzz, [60, 80, 60, 80, 60]);
      brStop(brRun.cycles);
      return;
    }
    const sec = Math.floor(elapsed);
    if (sec === brRun.lastSec) return;
    brRun.lastSec = sec;
    const cycle = Math.floor(sec / brRun.cycleLen);
    let within = sec - cycle * brRun.cycleLen;
    let idx = 0;
    while (within >= p.phases[idx].s) { within -= p.phases[idx].s; idx++; }
    const ph = p.phases[idx];
    const key = cycle + ":" + idx;
    if (key !== brRun.lastKey) { brRun.lastKey = key; brBuzz(st.buzz, ph.buzz); }

    const wEl = root.querySelector("#nt-pc-word");
    const cEl = root.querySelector("#nt-pc-count");
    const qEl = root.querySelector("#nt-pc-cue");
    const bEl = root.querySelector("#nt-pc-bar");
    const mEl = root.querySelector("#nt-pc-meta");
    if (wEl) wEl.textContent = ph.label;
    if (cEl) cEl.textContent = String(ph.s - within);
    if (qEl) qEl.textContent = ph.cue;
    if (mEl) mEl.textContent = `Breath ${cycle + 1} / ${brRun.cycles} · ${mmss(total - sec)} left`;
    if (bEl) {
      let h = "";
      for (let i = 0; i < ph.s; i++) h += `<i${i < within + 1 ? ' class="on"' : ""}></i>`;
      bEl.innerHTML = h;
    }
  }
  function brStart() {
    const st = loadBr();
    const p = BR_PATTERNS[st.pat];
    const l = p.lengths.find((x) => x.id === st.len[st.pat]) || p.lengths[0];
    brDoneCount = 0;
    brRun = { t0: Date.now(), cycles: brCyclesFor(p, l), cycleLen: brCycleLen(p), lastSec: -1, lastKey: "" };
    brRun.timer = setInterval(brTick, 200);
    brLock();
    render();
    brTick();
  }

  // ---------- DOM Helpers ----------
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  function buildModeToggle() {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "mode-toggle";
    btn.setAttribute("aria-label", "Switch background mode");
    const eff = (typeof effectiveTheme === "function" ? effectiveTheme() : null) || "eink";
    btn.innerHTML = typeof modeIcon === "function" ? modeIcon(eff) : "";
    btn.addEventListener("click", () => { if (typeof toggleTheme === "function") toggleTheme(); });
    return btn;
  }

  function last7Dates(today) {
    const out = [];
    for (let i = 6; i >= 0; i--) out.push(shiftISO(today, -i));
    return out;
  }

  function buildHeadbar(today, activeDate) {
    const bar = el("div", "nt-headbar");
    const row = el("div", "nt-headbar-row");
    const heading = el("div", "nt-heading");
    heading.appendChild(el("div", "nt-kicker", activeDate === today ? `TODAY · ${today}` : `LOG · ${activeDate}`));
    heading.appendChild(el("h1", "nt-title", "NITRO"));
    row.appendChild(heading);
    row.appendChild(buildModeToggle());
    bar.appendChild(row);

    // Sub-tab switcher: Circuit | Brthwrk | History
    const subnav = el("div", "nt-subnav");
    [["circuit", "CIRCUIT"], ["brthwrk", "BRTHWRK"], ["history", "LOG"]].forEach(([id, label]) => {
      const b = el("button", "nt-sub-btn" + (subView === id ? " active" : ""), label);
      b.type = "button";
      b.setAttribute("aria-pressed", String(subView === id));
      b.addEventListener("click", () => {
        if (subView === "brthwrk" && id !== "brthwrk" && brRun) brStop(0);
        subView = id;
        render();
      });
      subnav.appendChild(b);
    });
    bar.appendChild(subnav);

    // 7-day Training Strip (20m / Strength / Badminton)
    const days = last7Dates(today);
    const logs = loadLogs();
    let c20 = 0, cStr = 0, cBd = 0;
    const strip = el("div", "nt-week");
    days.forEach((dISO) => {
      const rec = logs[dISO] || defaultDay(dISO);
      const has20 = !!rec.daily20;
      const hasStr = !!(rec.circuit && rec.circuit.done);
      const hasBd = !!rec.badminton;
      if (has20) c20++;
      if (hasStr) cStr++;
      if (hasBd) cBd++;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "nt-day" + (dISO === today ? " today" : "") + (dISO === activeDate ? " selected" : "");
      btn.setAttribute("aria-pressed", String(dISO === activeDate));
      btn.appendChild(el("span", "nt-day-lbl", dISO === today ? "Today" : dayShort(dISO)));
      const marks = el("span", "nt-day-marks");
      marks.appendChild(el("i", "nt-dot m20" + (has20 ? " on" : ""), "20"));
      marks.appendChild(el("i", "nt-dot mstr" + (hasStr ? " on" : ""), "S"));
      marks.appendChild(el("i", "nt-dot mbd" + (hasBd ? " on" : ""), "B"));
      btn.appendChild(marks);
      btn.addEventListener("click", () => {
        selectedDate = dISO === today ? null : dISO;
        if (subView === "history") subView = "circuit";
        render();
      });
      strip.appendChild(btn);
    });
    bar.appendChild(strip);
    bar.appendChild(el("div", "nt-week-sum",
      `7D · ${c20}/7 20-MIN · ${cStr} NITRO · ${cBd} BADMINTON` +
      (activeDate !== today ? " · Tap Today to jump back" : "")));

    return bar;
  }

  function buildTrackerSection(today, activeDate) {
    const day = getDay(activeDate);
    const cfg = loadCfg();
    const sec = el("section", "nt-tracker");

    const head = el("div", "nt-sec-head");
    head.appendChild(el("h2", "nt-sec-title", activeDate === today ? "Daily Checklist" : `Checklist · ${dayLabel(activeDate)}`));
    if (activeDate !== today) {
      const backBtn = el("button", "nt-chip-btn", "Jump to Today");
      backBtn.type = "button";
      backBtn.addEventListener("click", () => { selectedDate = null; render(); });
      head.appendChild(backBtn);
    }
    sec.appendChild(head);

    // 1. Daily 20-min movement card
    const card20 = el("div", "nt-check-card" + (day.daily20 ? " done" : ""));
    const top20 = el("button", "nt-check-row");
    top20.type = "button";
    top20.setAttribute("aria-pressed", String(day.daily20));
    top20.appendChild(el("span", "nt-box", day.daily20 ? "✓" : ""));
    const copy20 = el("span", "nt-check-copy");
    copy20.appendChild(el("strong", "nt-check-name", "Daily 20-min Movement"));
    copy20.appendChild(el("span", "nt-check-sub",
      day.badminton
        ? "Badminton-day floor: 20m easy Zone 2, core finisher, or walk"
        : "Minimum daily movement floor — NITRO, Zone 2, walk, or mobility"));
    top20.appendChild(copy20);
    top20.appendChild(el("span", "nt-check-badge", day.daily20 ? `${day.daily20Min}m` : "LOG"));
    top20.addEventListener("click", () => {
      updateDay(activeDate, (d) => { d.daily20 = !d.daily20; return d; });
    });
    card20.appendChild(top20);

    const pills20 = el("div", "nt-pill-row");
    MODES_20M.forEach((m) => {
      const b = el("button", "nt-pill" + (day.daily20Mode === m.id ? " active" : ""), m.label);
      b.type = "button";
      b.addEventListener("click", () => {
        updateDay(activeDate, (d) => { d.daily20Mode = m.id; return d; });
      });
      pills20.appendChild(b);
    });
    const sep20 = el("span", "nt-pill-sep", "·");
    pills20.appendChild(sep20);
    MINS_20M.forEach((min) => {
      const b = el("button", "nt-pill" + (day.daily20Min === min ? " active" : ""), `${min}m`);
      b.type = "button";
      b.addEventListener("click", () => {
        updateDay(activeDate, (d) => { d.daily20Min = min; if (!d.daily20) d.daily20 = true; return d; });
      });
      pills20.appendChild(b);
    });
    card20.appendChild(pills20);
    sec.appendChild(card20);

    // 2. Badminton Session card + post-session checklist
    const cardBd = el("div", "nt-check-card" + (day.badminton ? " done" : ""));
    const topBd = el("button", "nt-check-row");
    topBd.type = "button";
    topBd.setAttribute("aria-pressed", String(day.badminton));
    topBd.appendChild(el("span", "nt-box", day.badminton ? "✓" : ""));
    const copyBd = el("span", "nt-check-copy");
    copyBd.appendChild(el("strong", "nt-check-name", "Badminton Session"));
    copyBd.appendChild(el("span", "nt-check-sub",
      day.badminton
        ? `${day.bdVenue} · ${day.bdDur} min · ${day.bdLevel}`
        : "Competitive court session (does not replace daily floor)"));
    topBd.appendChild(copyBd);
    const protoCount = BD_PROTOCOLS.filter(([k]) => day.bdChecks[k]).length;
    topBd.appendChild(el("span", "nt-check-badge", day.badminton ? `${protoCount}/3` : "LOG"));
    topBd.addEventListener("click", () => {
      updateDay(activeDate, (d) => { d.badminton = !d.badminton; return d; });
    });
    cardBd.appendChild(topBd);

    if (day.badminton) {
      const bdMeta = el("div", "nt-bd-meta");
      const r1 = el("div", "nt-pill-row");
      BD_VENUES.forEach((v) => {
        const b = el("button", "nt-pill" + (day.bdVenue === v ? " active" : ""), v);
        b.type = "button";
        b.addEventListener("click", () => updateDay(activeDate, (d) => { d.bdVenue = v; return d; }));
        r1.appendChild(b);
      });
      bdMeta.appendChild(r1);

      const r2 = el("div", "nt-pill-row");
      BD_DURS.forEach((dur) => {
        const b = el("button", "nt-pill" + (day.bdDur === dur ? " active" : ""), `${dur}m`);
        b.type = "button";
        b.addEventListener("click", () => updateDay(activeDate, (d) => { d.bdDur = dur; return d; }));
        r2.appendChild(b);
      });
      r2.appendChild(el("span", "nt-pill-sep", "·"));
      BD_LEVELS.forEach((lvl) => {
        const b = el("button", "nt-pill" + (day.bdLevel === lvl ? " active" : ""), lvl);
        b.type = "button";
        b.addEventListener("click", () => updateDay(activeDate, (d) => { d.bdLevel = lvl; return d; }));
        r2.appendChild(b);
      });
      bdMeta.appendChild(r2);

      const protoWrap = el("div", "nt-proto-list");
      BD_PROTOCOLS.forEach(([key, text]) => {
        const checked = !!day.bdChecks[key];
        const pBtn = el("button", "nt-proto-item" + (checked ? " done" : ""));
        pBtn.type = "button";
        pBtn.setAttribute("aria-pressed", String(checked));
        pBtn.appendChild(el("span", "nt-proto-box", checked ? "✓" : ""));
        pBtn.appendChild(el("span", "", text));
        pBtn.addEventListener("click", () => {
          updateDay(activeDate, (d) => { d.bdChecks[key] = !d.bdChecks[key]; return d; });
        });
        protoWrap.appendChild(pBtn);
      });
      bdMeta.appendChild(protoWrap);

      if (activeDate === today && cfg.rounds > 2) {
        const tip = el("div", "nt-bd-tip");
        tip.appendChild(el("span", "", "Badminton today: cap strength at 2 rounds or core finisher (RPE ≤ 7)."));
        const capBtn = el("button", "nt-chip-btn", "Set 2 rounds");
        capBtn.type = "button";
        capBtn.addEventListener("click", () => {
          const c = loadCfg();
          c.rounds = 2;
          ensureSession(c);
          saveCfg(c);
          render();
        });
        tip.appendChild(capBtn);
        bdMeta.appendChild(tip);
      }

      cardBd.appendChild(bdMeta);
    }
    sec.appendChild(cardBd);

    // 3. CONCURSUS Exercise Link (when viewing Today and a roll exists)
    if (activeDate === today && typeof CONCURSUS !== "undefined") {
      const cc = CONCURSUS.status();
      if (cc.roll !== null) {
        const mandate = CONCURSUS.mandateFor(cc.roll).exercise;
        const exDone = !!cc.domains.exercise;
        const ccRow = el("div", "nt-cc-link" + (exDone ? " done" : ""));
        const info = el("div", "nt-cc-link-copy");
        info.appendChild(el("span", "nt-cc-kicker", `CONCURSUS ROLL ${cc.roll} · EXERCISE`));
        info.appendChild(el("strong", "nt-cc-name", mandate.name));
        ccRow.appendChild(info);
        const btn = el("button", "nt-chip-btn" + (exDone ? " active" : ""), exDone ? "✓ Done" : "Mark Done");
        btn.type = "button";
        btn.addEventListener("click", () => {
          CONCURSUS.toggleDomain("exercise");
          render();
        });
        ccRow.appendChild(btn);
        sec.appendChild(ccRow);
      }
    }

    return sec;
  }

  function renderMoveRow(slotLabel, mv, checked, showFig, onToggle, plain) {
    const li = el("li", "nt-row" + (checked ? " done" : ""));
    const checkBtn = el("button", "nt-row-check");
    checkBtn.type = "button";
    checkBtn.setAttribute("aria-pressed", String(checked));
    checkBtn.appendChild(el("span", "nt-slot" + (plain ? " plain" : "") + (checked ? " done" : ""), checked ? "✓" : slotLabel));
    const mid = el("span", "nt-move-text");
    mid.appendChild(el("span", "nt-move-name", mv.n));
    mid.appendChild(el("span", "nt-move-cue", mv.c));
    checkBtn.appendChild(mid);
    const dose = el("span", "nt-dose");
    dose.appendChild(el("span", "nt-dose-n", String(mv.reps)));
    dose.appendChild(el("span", "nt-dose-u", mv.u));
    checkBtn.appendChild(dose);
    checkBtn.addEventListener("click", onToggle);
    li.appendChild(checkBtn);

    if (showFig && window.NITRO_POSES && window.NITRO_POSES[mv.n]) {
      const fig = el("div", "nt-fig");
      fig.setAttribute("role", "img");
      fig.setAttribute("aria-label", `Start and end position: ${mv.n}`);
      fig.innerHTML = window.NITRO_POSES[mv.n];
      li.appendChild(fig);
    }
    return li;
  }

  function buildCircuitSection(today) {
    const cfg = loadCfg();
    const ses = ensureSession(cfg);
    const day = getDay(today);
    const wrap = el("section", "nt-circuit");

    // Controls
    const ctlHead = el("div", "nt-sec-head");
    ctlHead.appendChild(el("h2", "nt-sec-title", "NITRO Circuit"));
    ctlHead.appendChild(el("span", "nt-sec-meta", `SESSION ${ses.code} · ${ses.rounds}R · ${ses.kit.map((k) => KIT_NAME[k]).join("+")}`));
    wrap.appendChild(ctlHead);

    const ctl = el("div", "nt-controls");

    // Kit ticks
    const kitRow = el("div", "nt-seg");
    KIT_ORDER.forEach((k) => {
      const active = cfg.kit.includes(k);
      const b = el("button", "nt-seg-btn" + (active ? " active" : ""), `${active ? "✓ " : ""}${KIT_NAME[k]}`);
      b.type = "button";
      b.setAttribute("aria-pressed", String(active));
      b.addEventListener("click", () => {
        const c = loadCfg();
        const on = c.kit.includes(k);
        if (on && c.kit.length === 1) return;
        if (k === "gym") c.kit = ["gym"];
        else if (c.kit[0] === "gym") c.kit = [k];
        else c.kit = KIT_ORDER.filter((x) => (x === k ? !on : c.kit.includes(x)));
        c.session = makeSession(c, c.session);
        saveCfg(c);
        render();
      });
      kitRow.appendChild(b);
    });
    ctl.appendChild(kitRow);

    // Rounds + Figures + Reroll row
    const ctl2 = el("div", "nt-ctl-row");
    const rSeg = el("div", "nt-seg nt-seg-rounds");
    [2, 3, 4].forEach((n) => {
      const b = el("button", "nt-seg-btn" + (cfg.rounds === n ? " active" : ""), `${n}R`);
      b.type = "button";
      b.setAttribute("aria-pressed", String(cfg.rounds === n));
      b.addEventListener("click", () => {
        const c = loadCfg();
        c.rounds = n;
        ensureSession(c);
        saveCfg(c);
        render();
      });
      rSeg.appendChild(b);
    });
    ctl2.appendChild(rSeg);

    const figToggle = el("button", "nt-fig-toggle" + (cfg.showFigures ? " active" : ""), cfg.showFigures ? "Figures On" : "Compact");
    figToggle.type = "button";
    figToggle.setAttribute("aria-pressed", String(cfg.showFigures));
    figToggle.addEventListener("click", () => {
      const c = loadCfg();
      c.showFigures = !c.showFigures;
      saveCfg(c);
      render();
    });
    ctl2.appendChild(figToggle);

    const reroll = el("button", "nt-reroll", "↻ Reroll");
    reroll.type = "button";
    reroll.addEventListener("click", rerollAll);
    ctl2.appendChild(reroll);
    ctl.appendChild(ctl2);

    if (cfg.kit[0] === "gym") {
      ctl.appendChild(el("p", "nt-gym-note",
        "Gym mode — pin-loaded machines, cable station, dumbbells and benches. Load whatever makes the last two reps hard but clean."));
    }
    wrap.appendChild(ctl);

    // Warm-up
    const warmBox = el("div", "nt-block nt-warm");
    const warmBar = el("div", "nt-block-bar plain");
    warmBar.appendChild(el("span", "nt-block-lt", "Warm-up"));
    warmBar.appendChild(el("span", "nt-block-rt", "3 min · 1 pass"));
    warmBox.appendChild(warmBar);
    const warmList = el("ul", "nt-rows");
    ["W1", "W2", "W3"].forEach((k, idx) => {
      warmList.appendChild(renderMoveRow(
        String(idx + 1),
        ses.warm[k],
        !!ses.warmDone[k],
        cfg.showFigures,
        () => toggleWarm(k),
        true
      ));
    });
    warmBox.appendChild(warmList);
    wrap.appendChild(warmBox);

    // Working Blocks A, B, C
    ["A", "B", "C"].forEach((L) => {
      const meta = BLOCK_META[L];
      const block = el("div", "nt-block");
      const bar = el("div", "nt-block-bar");
      const titleGroup = el("div", "nt-block-titles");
      titleGroup.appendChild(el("span", "nt-block-lt", `Block ${meta.letter}`));
      titleGroup.appendChild(el("span", "nt-block-rt", meta.theme));
      bar.appendChild(titleGroup);

      // Round check pills R1..RN
      const rPills = el("div", "nt-round-pills");
      for (let i = 0; i < ses.rounds; i++) {
        const done = !!(ses.roundDone[L] && ses.roundDone[L][i]);
        const rb = el("button", "nt-rpill" + (done ? " done" : ""), `R${i + 1}${done ? " ✓" : ""}`);
        rb.type = "button";
        rb.setAttribute("aria-pressed", String(done));
        rb.addEventListener("click", () => toggleRound(L, i));
        rPills.appendChild(rb);
      }
      bar.appendChild(rPills);
      block.appendChild(bar);

      const ul = el("ul", "nt-rows");
      [L + "1", L + "2"].forEach((slot) => {
        ul.appendChild(renderMoveRow(
          slot,
          ses.work[slot],
          !!ses.moveDone[slot],
          cfg.showFigures,
          () => toggleMove(slot),
          false
        ));
      });
      block.appendChild(ul);

      const swap = el("button", "nt-swap", `↻ Swap block ${L}`);
      swap.type = "button";
      swap.addEventListener("click", () => swapBlock(L));
      block.appendChild(swap);
      wrap.appendChild(block);
    });

    // Complete / Log Circuit CTA
    const isLogged = !!(day.circuit && day.circuit.done);
    const doneBtn = el("button", "nt-finish-btn" + (isLogged ? " done" : ""),
      isLogged
        ? `✓ NITRO ${day.circuit.code} Logged (${day.circuit.rounds}R)`
        : `✓ Log NITRO ${ses.code} Complete`);
    doneBtn.type = "button";
    doneBtn.addEventListener("click", () => logCircuitDone(ses));
    wrap.appendChild(doneBtn);

    return wrap;
  }

  function buildBrthwrkSection() {
    const st = loadBr();
    const p = BR_PATTERNS[st.pat];
    const l = p.lengths.find((x) => x.id === st.len[st.pat]) || p.lengths[0];
    const totalCycles = brCyclesFor(p, l);
    const wrap = el("section", "nt-br");

    // Pattern / Length / Cue controls
    const patSeg = el("div", "nt-seg");
    ["res", "sigh"].forEach((k) => {
      const b = el("button", "nt-seg-btn" + (st.pat === k ? " active" : ""), BR_PATTERNS[k].name);
      b.type = "button";
      b.addEventListener("click", () => {
        if (brRun) brStop(0);
        const s = loadBr(); s.pat = k; saveBr(s); render();
      });
      patSeg.appendChild(b);
    });
    wrap.appendChild(patSeg);

    const lenRow = el("div", "nt-ctl-row");
    const lenSeg = el("div", "nt-seg");
    p.lengths.forEach((item) => {
      const b = el("button", "nt-seg-btn" + (item.id === l.id ? " active" : ""), item.label);
      b.type = "button";
      b.addEventListener("click", () => {
        if (brRun) brStop(0);
        const s = loadBr(); s.len[s.pat] = item.id; saveBr(s); render();
      });
      lenSeg.appendChild(b);
    });
    lenRow.appendChild(lenSeg);

    const cueSeg = el("div", "nt-seg nt-seg-cue");
    [["on", "Buzz"], ["off", "Silent"]].forEach(([id, lbl]) => {
      const on = (st.buzz && id === "on") || (!st.buzz && id === "off");
      const b = el("button", "nt-seg-btn" + (on ? " active" : ""), lbl);
      b.type = "button";
      b.addEventListener("click", () => {
        const s = loadBr(); s.buzz = id === "on";
        if (s.buzz) brBuzz(true, [40]);
        saveBr(s); render();
      });
      cueSeg.appendChild(b);
    });
    lenRow.appendChild(cueSeg);
    wrap.appendChild(lenRow);

    // Pacer
    const pacer = el("div", "nt-pacer");
    const word = brRun ? "In" : (brDoneCount ? "Done" : "Ready");
    const cnt = brRun ? String(p.phases[0].s) : String(brDoneCount || totalCycles);
    const cue = brRun
      ? p.phases[0].cue
      : (brDoneCount
        ? `${brDoneCount === 1 ? "breath" : "breaths"} · notice how you feel`
        : `${totalCycles === 1 ? "breath" : "breaths"} · sit or stand tall, shoulders down`);
    const meta = brRun ? "" : `${mmss(totalCycles * brCycleLen(p))} total`;

    const pw = el("div", "nt-pc-word", word); pw.id = "nt-pc-word";
    const pc = el("div", "nt-pc-count", cnt); pc.id = "nt-pc-count";
    const pq = el("div", "nt-pc-cue", cue); pq.id = "nt-pc-cue";
    const pb = el("div", "nt-pc-bar"); pb.id = "nt-pc-bar";
    for (let i = 0; i < p.phases[0].s; i++) pb.appendChild(el("i"));
    const pm = el("div", "nt-pc-meta", meta); pm.id = "nt-pc-meta";

    pacer.appendChild(pw);
    pacer.appendChild(pc);
    pacer.appendChild(pq);
    pacer.appendChild(pb);
    pacer.appendChild(pm);

    const startBtn = el("button", "nt-finish-btn" + (brRun ? " active" : ""),
      brRun ? "■ Stop" : "▶ Start Brthwrk");
    startBtn.type = "button";
    startBtn.addEventListener("click", () => { brRun ? brStop(0) : brStart(); });
    pacer.appendChild(startBtn);
    wrap.appendChild(pacer);

    // Evidence card
    const ev = el("div", "nt-br-card");
    const evTop = el("div", "nt-br-top");
    evTop.appendChild(el("strong", "", `${p.name} · ${p.recipe}`));
    evTop.appendChild(el("span", "nt-br-grade", p.grade));
    ev.appendChild(evTop);
    ev.appendChild(el("p", "nt-br-use", p.use));
    ev.appendChild(el("p", "nt-br-why", p.why));
    ev.appendChild(el("p", "nt-br-src", p.src));
    wrap.appendChild(ev);

    return wrap;
  }

  function buildHistorySection(today) {
    const logs = loadLogs();
    const wrap = el("section", "nt-history");

    // 30-day summary
    let d30_20 = 0, d30_str = 0, d30_bd = 0, d30_proto = 0;
    const rows = [];
    for (let i = 0; i < 30; i++) {
      const iso = shiftISO(today, -i);
      const d = logs[iso];
      if (!d) continue;
      const hasAny = d.daily20 || d.badminton || (d.circuit && d.circuit.done);
      if (!hasAny) continue;
      if (d.daily20) d30_20++;
      if (d.circuit && d.circuit.done) d30_str++;
      if (d.badminton) {
        d30_bd++;
        if (BD_PROTOCOLS.every(([k]) => d.bdChecks && d.bdChecks[k])) d30_proto++;
      }
      rows.push(d);
    }

    const sum = el("div", "nt-hist-sum");
    sum.appendChild(el("div", "nt-hist-kicker", "LAST 30 DAYS"));
    const grid = el("div", "nt-hist-grid");
    [
      [String(d30_20), "20-min days"],
      [String(d30_str), "NITRO circuits"],
      [String(d30_bd), "Badminton"],
      [d30_bd ? `${d30_proto}/${d30_bd}` : "—", "Post-BD 3/3"],
    ].forEach(([val, lbl]) => {
      const cell = el("div", "nt-hist-cell");
      cell.appendChild(el("strong", "", val));
      cell.appendChild(el("span", "", lbl));
      grid.appendChild(cell);
    });
    sum.appendChild(grid);
    wrap.appendChild(sum);

    if (!rows.length) {
      wrap.appendChild(el("p", "nt-empty", "No training days logged yet. Tick Daily 20m, Badminton, or finish a NITRO circuit."));
      return wrap;
    }

    const list = el("div", "nt-hist-list");
    rows.forEach((d) => {
      const item = el("button", "nt-hist-row");
      item.type = "button";
      const left = el("div", "nt-hist-left");
      left.appendChild(el("strong", "nt-hist-date", `${dayLabel(d.date)} · ${dayShort(d.date)}`));
      const tags = [];
      if (d.daily20) {
        const modeObj = MODES_20M.find((m) => m.id === d.daily20Mode);
        tags.push(`20m✓ ${modeObj ? modeObj.label : ""} ${d.daily20Min || 20}m`);
      }
      if (d.circuit && d.circuit.done) {
        tags.push(`NITRO ${d.circuit.code} · ${d.circuit.rounds}R ${(d.circuit.kit || []).map((k) => KIT_NAME[k] || k).join("+")}`);
      }
      if (d.badminton) {
        const pCnt = BD_PROTOCOLS.filter(([k]) => d.bdChecks && d.bdChecks[k]).length;
        tags.push(`BDM ${d.bdVenue} ${d.bdDur}m (${pCnt}/3)`);
      }
      left.appendChild(el("span", "nt-hist-tags", tags.join(" · ")));
      item.appendChild(left);
      item.appendChild(el("span", "nt-hist-open", "Edit →"));
      item.addEventListener("click", () => {
        selectedDate = d.date === today ? null : d.date;
        subView = "circuit";
        render();
      });
      list.appendChild(item);
    });
    wrap.appendChild(list);

    return wrap;
  }

  function render() {
    if (!root) return;
    const today = localISO();
    const activeDate = selectedDate || today;
    root.innerHTML = "";

    const headbar = buildHeadbar(today, activeDate);
    root.appendChild(headbar);

    const body = el("div", "nt-body");
    if (subView === "circuit") {
      body.appendChild(buildTrackerSection(today, activeDate));
      if (activeDate === today) body.appendChild(buildCircuitSection(today));
    } else if (subView === "brthwrk") {
      body.appendChild(buildBrthwrkSection());
    } else {
      body.appendChild(buildHistorySection(today));
    }
    root.appendChild(body);
  }

  function init(container) {
    if (!container) return;
    root = container;
    render();
    syncRemote();
  }

  function pause() {
    if (brRun) brStop(0);
  }

  return { init, pause, render, syncRemote, getDay };
})();
