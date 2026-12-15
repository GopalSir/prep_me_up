// GATE CSE — Operating Systems Knowledge Graph & Verified PYQ Checks.
// Optional `q` on a parent node is the prompt shown when it is opened (asked aloud in 1:1 live mode).
// `check` objects are GENERATED from pipeline/verified_pyqs.json by pipeline/sync_checks.py. Do not edit them
// here: add or fix the record in the pipeline, then run `python3 pipeline/sync_checks.py`.
window.SUBJECT = {
  name: "GATE · Operating Systems",
  root: {
    id: "os-root",
    tag: "GATE CSE",
    term: "Operating Systems",
    note: "Resource manager & hardware abstraction layer across CPU, memory, and storage.",
    q: "What are the three big jobs of an operating system?",
    a: [
      {
        id: "proc-mgmt",
        tag: "CORE 01",
        term: "Process Management",
        note: "Execution contexts, CPU multiplexing, synchronization, and deadlock control.",
        q: "What does the OS need to run many processes correctly?",
        check: {
          source: "GATE CSE 2017-2 · Q7",
          go: 118240,
          q: "Which of these are shared by all threads of a process?\nI. Program counter\nII. Stack\nIII. Address space\nIV. Registers",
          options: [
            "I and II only",
            "III only",
            "IV only",
            "III and IV only"
          ],
          answer: 1,
          why: "Each thread keeps its own program counter, registers and stack so it can run independently. The address space (code, data, heap) belongs to the process and is shared."
        },
        a: [
          {
            id: "cpu-sched",
            tag: "SCHEDULING",
            term: "CPU Scheduling",
            note: "Dispatching ready threads onto cores to optimize turnaround, waiting, or response time.",
            q: "Which scheduling policies come up most in GATE?",
            check: {
              source: "GATE CSE 2020 · Q12",
              go: 333219,
              q: "With preemptive scheduling, which state transitions are possible?\nI. Running to Ready\nII. Ready to Running\nIII. Blocked to Running\nIV. Blocked to Ready",
              options: [
                "I, II and III only",
                "II and III only",
                "I, II and IV only",
                "I, II, III and IV"
              ],
              answer: 2,
              why: "Preemption sends a running process back to ready (I), the dispatcher moves ready to running (II), and an I/O completion moves blocked to ready (IV). A blocked process never jumps straight to running."
            },
            a: [
              {
                id: "fcfs",
                tag: "NON-PREEMPTIVE",
                term: "FCFS",
                note: "Arrival-order execution. Simple, zero starvation, but vulnerable to the convoy effect.",
              },
              {
                id: "sjf-srtf",
                tag: "OPTIMAL WAIT",
                term: "SJF / SRTF",
                note: "Shortest burst first minimizes average waiting time. SRTF is its preemptive counterpart.",
                check: {
                  source: "GATE CSE 2016-1 · Q20",
                  go: 39655,
                  q: "CPU-bound processes with unequal burst lengths all arrive at the same time. Which policy minimises their average waiting time in the ready queue?",
                  options: [
                    "Shortest remaining time first",
                    "Round-robin with a quantum smaller than the shortest burst",
                    "Uniform random",
                    "Highest priority first, priority proportional to burst length"
                  ],
                  answer: 0,
                  why: "With simultaneous arrival, SRTF runs the jobs shortest-first, which is exactly SJF, and running shorter jobs first minimises average waiting time."
                }
              },
              {
                id: "round-robin",
                tag: "TIME-SLICED",
                term: "Round Robin",
                note: "Preemptive circular queue with fixed quantum q. Balances responsiveness against context switches.",
                check: {
                  source: "GATE IT 2008 · Q55",
                  go: 3365,
                  q: "If the round-robin time slice is longer than the time any process needs to run, the policy:",
                  options: [
                    "Degenerates to shortest job first",
                    "Degenerates to priority scheduling",
                    "Degenerates to first come first serve",
                    "None of the above"
                  ],
                  answer: 2,
                  why: "No process is ever preempted, so each runs to completion in arrival order, which is FCFS."
                }
              }
            ]
          },
          {
            id: "sync",
            tag: "CONCURRENCY",
            term: "Synchronization",
            note: "Enforcing Mutual Exclusion, Progress, and Bounded Waiting across critical sections.",
            q: "Which tools enforce mutual exclusion?",
            a: [
              {
                id: "semaphores",
                tag: "PRIMITIVE",
                term: "Semaphores",
                note: "Integer variable accessed via atomic wait() [P] and signal() [V] operations.",
                check: {
                  source: "ISRO 2015 · Q35",
                  go: 564,
                  q: "A counting semaphore starts at 7. Then 20 P (wait) and 15 V (signal) operations complete. What is its value now?",
                  options: [
                    "42",
                    "2",
                    "7",
                    "12"
                  ],
                  answer: 1,
                  why: "Each P subtracts 1 and each V adds 1: 7 - 20 + 15 = 2."
                }
              },
              {
                id: "peterson",
                tag: "SOFTWARE LOCK",
                term: "Peterson's Solution",
                note: "Classic 2-process software mutual exclusion using shared flag[2] and turn variables.",
              }
            ]
          },
          {
            id: "deadlock",
            tag: "RESOURCE GRAPH",
            term: "Deadlock Handling",
            note: "Four Coffman conditions: Mutual Exclusion, Hold & Wait, No Preemption, Circular Wait.",
          }
        ]
      },
      {
        id: "mem-mgmt",
        tag: "CORE 02",
        term: "Memory Management",
        note: "Virtual-to-physical address translation, fragmentation control, and demand paging.",
        q: "How does the OS map pages and decide what to evict?",
        a: [
          {
            id: "paging-tlb",
            tag: "TRANSLATION",
            term: "Paging & TLB",
            note: "Hardware associative cache for PTEs. EAT = h(t + m) + (1 − h)(t + 2m) for 1-level paging.",
            check: {
              source: "ISRO 2008 · Q47",
              go: 644,
              q: "On a context switch between processes, which of these does not necessarily have to be saved?",
              options: [
                "General purpose registers",
                "Translation look-aside buffer",
                "Program counter",
                "All of the above"
              ],
              answer: 1,
              why: "The TLB is only a cache of page-table entries. It can be flushed (or tagged with ASIDs) and refilled. Registers and the program counter are process state and must be saved."
            }
          },
          {
            id: "page-replacement",
            tag: "VIRTUAL MEMORY",
            term: "Page Replacement",
            note: "Eviction policies on page faults: FIFO, LRU (stack algorithm), and Optimal (Belady's min).",
            check: {
              source: "GATE CSE 2009 · Q9",
              go: 1301,
              q: "Under which page-replacement policy can Belady's anomaly occur?",
              options: [
                "FIFO",
                "Optimal",
                "LRU",
                "MRU"
              ],
              answer: 0,
              why: "Optimal, LRU and MRU are stack algorithms: the pages held with n frames are always a subset of those held with n+1, so more frames never mean more faults. FIFO lacks this property."
            }
          }
        ]
      },
      {
        id: "storage-fs",
        tag: "CORE 03",
        term: "Storage & File Systems",
        note: "Block allocation structures (inodes/FAT) and disk head seek scheduling.",
        q: "What decides the order in which pending disk requests are served?",
        check: {
          source: "GATE CSE 2017-2 · Q8",
          go: 118437,
          q: "If no external fragmentation is allowed, which file allocation schemes can be used?\nI. Contiguous\nII. Linked\nIII. Indexed",
          options: [
            "I and III only",
            "II only",
            "III only",
            "II and III only"
          ],
          answer: 3,
          why: "Linked and indexed allocation can use any free block anywhere on the disk. Contiguous allocation needs runs of adjacent free blocks, so it suffers from external fragmentation."
        },
        a: [
          {
            id: "disk-sched",
            tag: "I/O QUEUE",
            term: "Disk Scheduling",
            note: "Minimizing mechanical seek latency across cylinders: SSTF, SCAN, C-SCAN, LOOK.",
          }
        ]
      }
    ]
  }
};
