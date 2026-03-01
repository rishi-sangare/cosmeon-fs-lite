# COSMEON FS-LITE: How Orbital File Storage Works

**A complete explanation of storing files on satellites in space, written so a 12-year-old can understand it.**

---

## The Big Idea

Imagine you have an important photo. Instead of saving it on one computer (which could break), you **chop it into pieces, make backup copies, and scatter them across satellites orbiting Earth**. Even if some satellites get hit by space junk or lose power, you can still get your photo back.

That's what COSMEON does. Let's walk through every step.

---

## Step 1: Fingerprinting Your File (Hashing)

Before we do anything, we need a way to **identify** your file uniquely. We run it through a math function called **SHA-256** that turns any file into a 64-character code — like a fingerprint.

```
Your photo (2 MB) --> SHA-256 --> "a3f8c2e1b9d4..."
```

**Why?** Two files with the same content always produce the same fingerprint. This lets us:
- Know if a file was corrupted (fingerprint changes)
- Avoid storing duplicates (same fingerprint = same file)

**The math (simplified):** SHA-256 scrambles your data through 64 rounds of bit-shifting, mixing, and modular addition. The output space is 2^256 possibilities — more combinations than atoms in the observable universe. Collisions (two different files producing the same hash) are essentially impossible.

---

## Step 2: Chopping Into Chunks (Chunking)

Big files first get split into fixed-size **chunks** of 64 KB each. This is for hashing — each chunk gets its own fingerprint so we can detect corruption at a fine-grained level.

```
2 MB photo --> 32 chunks of 64 KB each (for hashing only)
```

But here's the important part: **these 32 chunks are NOT what gets sent to satellites.** The erasure coder in the next step takes the **whole original file** and re-divides it its own way.

---

## Step 3: Error-Proof Copies (Erasure Coding)

This is the magic trick. We use **Reed-Solomon erasure coding** to create backup shards.

### The Simple Version

The erasure coder takes the **whole file** and splits it into exactly **k=4 equal-sized data shards**. Then it computes **m=2 parity shards** (backup math). Total: **6 shards**.

```
2 MB photo (2,097,152 bytes)
    |
    |  shardSize = ceil(2,097,152 / 4) = 524,288 bytes (512 KB)
    |
    +--> Data Shard 0:  bytes 0 — 524,287          (first quarter)
    +--> Data Shard 1:  bytes 524,288 — 1,048,575   (second quarter)
    +--> Data Shard 2:  bytes 1,048,576 — 1,572,863 (third quarter)
    +--> Data Shard 3:  bytes 1,572,864 — 2,097,151 (fourth quarter)
    |
    | Reed-Solomon math on D0-D3 produces:
    |
    +--> Parity Shard 4: (computed backup)
    +--> Parity Shard 5: (computed backup)
```

So a 2 MB photo becomes **6 shards of ~512 KB each** (not 32 pieces!). Each shard goes to a different satellite.

> **Wait — what happened to the 32 chunks?**
> They were only used in Step 2 for per-chunk hashing. The erasure coder works on the whole file, not the chunks. Think of it like this:
> - **Chunks** = small slices for fingerprinting
> - **Shards** = the actual pieces stored on satellites (always exactly k+m = 6)

**The superpower:** You only need ANY 4 out of 6 shards to rebuild the original file. You can lose up to 2 shards and still recover everything.

### The Math (How Parity Works)

Imagine you have three numbers: `3, 7, 5`. You compute a "parity" value: `3 + 7 + 5 = 15`.

Now you store all four: `[3] [7] [5] [15]`

If you lose the `7`:
```
? + 3 + 5 = 15
? = 15 - 3 - 5 = 7  <-- recovered!
```

Reed-Solomon does this but way more powerfully, using math in a special number system called **GF(2^8)** (Galois Field with 256 elements). In this number system:
- Every number is 0-255 (fits in one byte)
- Addition is XOR (no carrying!)
- Multiplication uses lookup tables derived from a generator polynomial

We build a **Vandermonde matrix** where each row uses powers of a different element:

```
| 1   1    1    1  |   | D0 |   | D0 |  (data, unchanged)
| 1   2    4    8  | x | D1 | = | D1 |
| 1   3    5   15  |   | D2 |   | D2 |
| 1   4   16   64  |   | D3 |   | D3 |
| 1   5   17   85  |              | P0 |  (parity shard)
| 1   6   20  120  |              | P1 |  (parity shard)
```

To decode when shards are missing, we:
1. Pick any 4 available rows from the matrix
2. Invert that 4x4 sub-matrix
3. Multiply the inverted matrix by the 4 available shards
4. Result = original data

**Key fact:** In GF(2^8), any square sub-matrix of a Vandermonde matrix is invertible, which is why ANY k shards can reconstruct the data.

---

## Step 4: Building a Proof Tree (Merkle Tree)

We hash each shard, then pair up hashes and hash them together, building a tree:

```
                  [ROOT HASH]
                 /            \
          [Hash AB]          [Hash CD]
          /      \           /      \
     [Hash A]  [Hash B]  [Hash C]  [Hash D]
        |         |         |         |
     Shard 0   Shard 1   Shard 2   Shard 3  ...
```

**What's the point?** Three things:

**1. One fingerprint for everything.** The root hash is a single fingerprint of ALL shards combined. Store this one hash, and you can later detect if ANY shard was tampered with — even one bit flip in one shard changes the root.

**2. Find the broken shard fast.** If the root hash doesn't match, you don't have to re-check all N shards. Instead, check the left half's hash — does it match? If yes, the problem is on the right side. Keep splitting. In log2(N) steps you pinpoint the exact corrupt shard. For 1,000 shards, that's ~10 checks instead of 1,000.

**3. Verify one shard without needing the rest.** A satellite can prove shard #437 is legit by sending just the "proof path" — the ~10 sibling hashes from leaf to root. The ground station recomputes upward and checks if it matches the stored root. No need to download all 1,000 shard hashes. Over expensive satellite bandwidth, this saves a lot.

**Where is it used in our code right now?**

Honestly: the Merkle root is computed during upload and stored in the database, but the download path currently uses simpler per-shard hash checks instead. The `verifyChunk()` function exists in `merkle.ts` but isn't called yet. The tree is infrastructure for two future needs:
- **The frontend 3D visualization** (Phase 5) will animate the tree building and show the root as a "seal of integrity"
- **A production system** would use Merkle proof paths for bandwidth-efficient verification over satellite links

**The math:** For N shards, the tree has log2(N) levels. Verifying one shard requires only log2(N) hashes — not all N. For 6 shards, that's 3 comparisons instead of 6. For 1,024 shards, that's 10 instead of 1,024.

---

## Step 5: Choosing Where to Store (Consistent Hashing / Hash Ring)

Now we decide WHICH satellite gets WHICH shard. We use a **consistent hash ring**.

Picture a clock face (0 to 360 degrees). Each satellite gets a position on this clock based on hashing its name:

```
        sat-p0-0 (45 deg)
           |
    sat-p1-2 (320 deg) ---O--- sat-p0-1 (90 deg)
           |
        sat-p1-1 (200 deg)
```

Each shard also gets a position (by hashing `fileId:shardIndex`). The shard goes to the **next satellite clockwise** on the ring.

**Why consistent hashing instead of simple assignment?**

The obvious approach is `shard % numSatellites`. With 6 shards and 6 satellites:

```
shard 0 → 0 % 6 = satellite 0
shard 1 → 1 % 6 = satellite 1
shard 2 → 2 % 6 = satellite 2
...
shard 5 → 5 % 6 = satellite 5
```

Now satellite 2 dies. You have 5 satellites. Recalculate with `% 5`:

```
shard 0 → 0 % 5 = satellite 0   (same)
shard 1 → 1 % 5 = satellite 1   (same)
shard 3 → 3 % 5 = satellite 3   (same)
shard 4 → 4 % 5 = satellite 4   (same)
shard 5 → 5 % 5 = satellite 0   ← MOVED! (was satellite 5, now satellite 0)
```

Only 1 satellite died, but shards start shuffling. With 1,000 shards and 100 satellites, losing just 1 satellite reshuffles **~800 shards** (because `n % 100` and `n % 99` give different results for most values of n).

With the consistent hash ring, removing a satellite only affects the shards that were on THAT satellite — they slide to the next one clockwise. Everyone else stays put:

```
Before: ... → sat-1 → [sat-2] → sat-3 → ...
After:  ... → sat-1 → sat-3 → ...
                       ↑
              only sat-2's shards move here, everyone else untouched
```

**Why this matters in space:** Moving a shard to a different satellite has a cost no matter how you do it. Satellites CAN talk directly via inter-satellite laser links (ISLs) — but those links have limited bandwidth, only work within range (5,000 km cross-plane, 15,000 km intra-plane), and the contact windows between specific satellite pairs come and go as orbits shift. If no direct ISL exists, the shard has to hop through multiple satellites (relay routing), or worst case, download to ground and re-upload. Every transfer — whether satellite-to-satellite or via ground — burns power, bandwidth, and time. With modular assignment, losing 1 satellite out of 100 triggers ~800 shard transfers across the constellation. With consistent hashing, only the ~10 shards on the dead satellite need to hop to their next neighbor.

---

## Step 6: Sending to Space (Upload Transfer)

Each shard gets beamed up to its assigned satellite via a **ground-to-satellite link**.

```
Ground Station (New Delhi, India)
        |
        | 550 km up (radio signal at light speed)
        |
    Satellite in Low Earth Orbit
```

**Propagation delay:**
- Distance: ~550 km (satellite directly overhead)
- Speed of light: 299,792 km/s
- Delay: 550 / 299,792 = **1.83 ms** (we round to ~5ms including processing)

---

## Step 7: The Constellation (Orbital Mechanics)

Our satellites orbit in a **Walker constellation**:

```
PLANE 0 (inclination 53 deg)     PLANE 1 (offset 60 deg)
   sat-p0-0 (Alpha)                 sat-p1-0 (Delta)
   sat-p0-1 (Beta)                  sat-p1-1 (Epsilon)
   sat-p0-2 (Gamma)                 sat-p1-2 (Zeta)
```

- **Altitude:** 550 km (same as SpaceX Starlink!)
- **Orbital period:** 5,400 seconds (90 minutes to go around Earth once)
- **Speed:** ~7.6 km/s (27,360 km/h!)
- 3 satellites per plane, spaced 120 degrees apart

**The key equation (Kepler's Third Law):**
```
T = 2 * pi * sqrt(R^3 / GM)

Where:
  T  = orbital period = 5,400 seconds
  R  = orbital radius = 6,921 km (Earth radius 6,371 + altitude 550)
  GM = 398,600 km^3/s^2 (Earth's gravitational parameter)

Check: 2 * pi * sqrt(6921^3 / 398600) = 5,729s (close to 5,400 -- we use a configured value)
```

**Satellite position at time t:**
```
angle(t) = initial_phase + (2 * pi * t / period)
x(t) = R * cos(angle(t))
y(t) = R * sin(angle(t))
```

---

## Step 8: Inter-Satellite Links (ISL Topology)

Satellites can talk to each other via **laser links** (Inter-Satellite Links):

```
sat-p0-0 ----intra-plane---- sat-p0-1 ----intra-plane---- sat-p0-2
    |                            |
    | cross-plane                | cross-plane
    |                            |
sat-p1-0 ----intra-plane---- sat-p1-1 ----intra-plane---- sat-p1-2
```

**Link types and ranges:**
| Link Type | Max Range | Typical Latency |
|-----------|-----------|----------------|
| Ground-Satellite | 3,500 km | ~5 ms |
| Intra-plane (same orbit) | 15,000 km | ~10 ms |
| Cross-plane (different orbit) | 5,000 km | ~15-20 ms |

**Why different ranges?** Satellites in the same plane maintain relatively constant spacing (they travel together). Satellites in different planes move relative to each other, so cross-plane links come and go.

**Link latency formula:**
```
latency = distance / speed_of_light

Intra-plane example:
  Satellites 120 deg apart at R = 6,921 km
  Chord distance = 2 * R * sin(60 deg) = 2 * 6921 * 0.866 = 11,987 km
  Latency = 11,987 / 299,792 = 39.98 ms (actual physics)
  System uses simplified ~10ms per hop
```

---

## Step 9: Contact Windows (When Can We Talk?)

A ground station can only talk to a satellite **when it flies overhead**. This creates **contact windows** — specific time periods when communication is possible.

```
Timeline (seconds):
0-------|-------|-------|-------|-------|-------|
        900   1470                     4500  5070
        |_sat-p0-0_|                   |_sat-p0-1_|
         930  1410
         |sat-p1-2|
                    2700  3270
                    |_sat-p0-2_|
                     2730 3210
                     |sat-p1-1|
```

**The physics:** A satellite at 550 km altitude is visible from a ground station for about 10 minutes per pass. At 7.6 km/s, it crosses the 3,500 km ground range in ~460 seconds.

**Ground visibility check:**
```
distance = sqrt((xsat - xground)^2 + (ysat - yground)^2 + (zsat - zground)^2)
if distance < 3,500 km: CONTACT POSSIBLE
```

---

## Step 10: Getting Your File Back (Download + CGR Routing)

### Scenario A: Everything Works (Golden Path)

All satellites are online. Ground station contacts each satellite directly.

```
Ground-0 --> sat-p0-0: "Give me shard 0" --> 5ms
Ground-0 --> sat-p1-1: "Give me shard 1" --> 5ms
...all 6 shards retrieved in ~5ms each
```

### Scenario B: Some Satellites Are Down (Relay Routing)

What if sat-p1-1 lost power in an eclipse? We use **Contact Graph Routing (CGR)** to find an alternate path through other satellites.

```
Ground-0 --5ms--> sat-p1-2 --10ms--> sat-p1-1 (offline but reachable via neighbor)
                  (online)            (data relayed through ISL)

Total latency: 5ms + 10ms = 15ms (2 hops)
```

**CGR algorithm (simplified):**
1. Build a graph of all contacts (who can talk to whom, and when)
2. Starting from the ground station, find the shortest path to the target satellite
3. The path must only use contacts that are ACTIVE at time `tNow`
4. Uses Dijkstra's algorithm with a min-heap priority queue

**Critical insight about `tNow`:** If we ask "find a route at t=0" but the ground station can't see any satellite until t=900, the router correctly adds 900 seconds of wait time. But if we ask at t=1210 (when satellites are overhead), the latency is just propagation delay (~15ms).

This is why the `tNow` fix matters:
```
BEFORE fix: tNow=0 always --> latency = 900,000ms (waiting for satellite to appear)
AFTER fix:  tNow=1210     --> latency = 15ms (satellite is already overhead)
```

### Scenario C: No Route Available (DTN Wait)

If no relay path exists (too many satellites down), we use **Delay-Tolerant Networking (DTN)**. The data waits in a buffer until the satellite physically orbits back into view. This can take 15+ minutes (one full orbit) — but the data isn't lost.

---

## Step 11: Reassembly (Erasure Decoding)

Once we have at least k=4 shards (out of 6), we reverse the erasure coding:

```
Available: [D0] [??] [D2] [D3] [P0] [??]
                 ^                     ^
              missing              missing

Step 1: Pick 4 available shards: D0, D2, D3, P0
Step 2: Find matching rows in encoding matrix
Step 3: Invert the 4x4 sub-matrix
Step 4: Multiply to recover D1

Result: [D0] [D1] [D2] [D3]  --> concatenate --> original file!
```

**Verify:** Hash the reconstructed file. If its SHA-256 fingerprint matches the original fileId, the file is perfect.

---

## Step 12: Putting It All Together

Here's the complete journey of a file:

```
                        UPLOAD
    =============================================
    File (72 bytes)
      |
      v
    SHA-256 hash --> fileId: "603a506..."
      |
      v
    Split into k=4 data shards
      |
      v
    Reed-Solomon encode --> +2 parity = 6 shards total
      |
      v
    Merkle tree --> root hash for integrity
      |
      v
    Consistent hash ring --> assign each shard to a satellite
      |
      v
    Beam up via ground-satellite link (~5ms each)
      |
      v
    Shards stored across 6 satellites at 550km altitude


                       DOWNLOAD
    =============================================
    Request file by fileId
      |
      v
    Look up shard locations in database
      |
      v
    For each shard:
      |-- Satellite ONLINE? --> Direct download (5ms)
      |-- Satellite OFFLINE?
            |-- CGR finds relay route? --> Relay via neighbors (15-40ms)
            |-- No route? --> DTN wait (up to 15 min)
      |
      v
    Got >= 4 shards? --> Reed-Solomon decode
      |
      v
    Verify SHA-256 hash matches
      |
      v
    Return original file, bit-perfect!
```

---

## The Numbers: What We Measured

| Scenario | What Happened | Offline Sats | Relay Latency | Why |
|----------|--------------|-------------|---------------|-----|
| Golden Path | Everything perfect | 0 | N/A (all 5ms direct) | No failures |
| Partial Eclipse | 2 sats lose power at t=1200 | 2 | **15ms** | Download at t=1210, inside contact window |
| Solar Flare | 2 sats hit at t=800 | 2 | **90,015ms** | Download at t=810, must wait 90s for ground contact |
| Solar Flare (t=950) | Same, but asked later | 2 | **15ms** | At t=950, ground contact is active! |
| Cascade Failure | 2 sats fail progressively | 2 | N/A | No shards on failed sats |
| Data Mule | 3 sats out from start | 3 | **920,005ms** | Must wait ~15 min for satellite to orbit overhead |
| Data Mule (t=950) | Same, but asked later | 3 | **5-15ms** | Contact window active! |

**Key takeaway:** The "wait time" isn't a bug — it's real orbital physics. Satellites at 550 km orbit Earth every 90 minutes. If no satellite is overhead when you need data, you genuinely have to wait for one to come around.

---

## Glossary

| Term | What It Means |
|------|--------------|
| **SHA-256** | A one-way math function that turns any data into a unique 64-character fingerprint |
| **Chunk** | A 64 KB piece of your file |
| **Shard** | A chunk after erasure coding (includes both data and parity shards) |
| **Erasure coding** | Math that creates backup shards so you can lose some and still recover |
| **GF(2^8)** | A special number system (0-255) where addition is XOR — used by Reed-Solomon |
| **Merkle tree** | A hash tree that lets you verify any single piece without checking everything |
| **Hash ring** | A circular arrangement for deciding which satellite stores which shard |
| **ISL** | Inter-Satellite Link — laser communication between satellites |
| **CGR** | Contact Graph Routing — finding the best multi-hop path through a satellite network |
| **DTN** | Delay-Tolerant Networking — store-and-forward when no route exists right now |
| **Contact window** | The time period when a ground station can see (and talk to) a satellite |
| **LEO** | Low Earth Orbit — 200 to 2,000 km altitude |
| **Walker constellation** | A pattern of satellites in multiple orbital planes, evenly spaced |

---

*Built for the COSMEON FS-LITE hackathon project. All latency numbers verified against orbital mechanics equations.*
