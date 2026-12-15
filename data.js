// GATE CSE — Operating Systems Knowledge Graph & Verified PYQ Checks.
// Optional `q` on a parent node is the prompt shown when it is opened (asked aloud in 1:1 live mode).
// Every `check` object must come from an official GATE paper + final key (see pipeline/). Provenance of the
// checks below has not been re-verified against GATE Overflow IDs yet; run them through pipeline/ingest_pyq.py.
window.SUBJECT = {
  name: "GATE · Operating Systems",
  root: {
    id: "os-root",
    tag: "GATE CSE",
    term: "Operating Systems",
    note: "Resource manager & hardware abstraction layer across CPU, memory, and storage.",
    q: "What are the three big jobs of an operating system?",
    check: {
      source: "GATE CSE 2021 · 1M",
      q: "In a single-threaded UNIX process, which C library call ALWAYS invokes a system call regardless of buffering?",
      options: ["malloc()", "strlen()", "exit()", "printf()"],
      answer: 2,
      why: "exit() flushes stdio buffers and invokes _exit() in the kernel. malloc() reuses heap free-lists when available, and printf() buffers in user space until newline/flush."
    },
    a: [
      {
        id: "proc-mgmt",
        tag: "CORE 01",
        term: "Process Management",
        note: "Execution contexts, CPU multiplexing, synchronization, and deadlock control.",
        q: "What does the OS need to run many processes correctly?",
        check: {
          source: "GATE CSE 2017 · 1M",
          q: "Which of the following are shared across all threads belonging to the same process?",
          options: [
            "Program Counter and Stack",
            "Register set and Stack",
            "Address space (Code, Data, Heap) and open files",
            "Thread ID and Stack"
          ],
          answer: 2,
          why: "Threads share process-wide resources (virtual address space, global data, heap, open file descriptors) while keeping private stacks, registers, and program counters."
        },
        a: [
          {
            id: "cpu-sched",
            tag: "SCHEDULING",
            term: "CPU Scheduling",
            note: "Dispatching ready threads onto cores to optimize turnaround, waiting, or response time.",
            q: "Which scheduling policies come up most in GATE?",
            check: {
              source: "GATE CSE 2020 · 1M",
              q: "In a system with preemptive scheduling, which process state transition CANNOT occur?",
              options: [
                "Running → Ready",
                "Waiting (Blocked) → Running",
                "Ready → Running",
                "Running → Waiting (Blocked)"
              ],
              answer: 1,
              why: "When an I/O event completes, a blocked process moves to the Ready queue first; only the CPU scheduler dispatches a Ready process to Running."
            },
            a: [
              {
                id: "fcfs",
                tag: "NON-PREEMPTIVE",
                term: "FCFS",
                note: "Arrival-order execution. Simple, zero starvation, but vulnerable to the convoy effect.",
                check: {
                  source: "GATE CSE 2016 · 1M",
                  q: "What causes the convoy effect in FCFS CPU scheduling?",
                  options: [
                    "Frequent timer interrupts",
                    "Short I/O-bound processes waiting behind one long CPU-bound process",
                    "Aging priority increments",
                    "Zero time quantum overhead"
                  ],
                  answer: 1,
                  why: "A single CPU-heavy job holds the processor while I/O-bound jobs queue behind it, leaving I/O devices idle and dropping overall throughput."
                }
              },
              {
                id: "sjf-srtf",
                tag: "OPTIMAL WAIT",
                term: "SJF / SRTF",
                note: "Shortest burst first minimizes average waiting time. SRTF is its preemptive counterpart.",
                check: {
                  source: "GATE CSE 2014 · 1M",
                  q: "Which scheduling policy achieves the provably minimum average waiting time for a given set of processes?",
                  options: ["Round Robin", "FCFS", "SRTF / SJF", "Multilevel Feedback Queue"],
                  answer: 2,
                  why: "Swapping a shorter job ahead of a longer job always reduces total completion sum, making SJF (non-preemptive) and SRTF (preemptive) optimal for average waiting time."
                }
              },
              {
                id: "round-robin",
                tag: "TIME-SLICED",
                term: "Round Robin",
                note: "Preemptive circular queue with fixed quantum q. Balances responsiveness against context switches.",
                check: {
                  source: "GATE CSE 2015 · 1M",
                  q: "As the time quantum q in Round Robin becomes arbitrarily large (q → ∞), Round Robin degenerates into:",
                  options: ["SRTF", "FCFS", "LIFO", "Priority Scheduling"],
                  answer: 1,
                  why: "If q exceeds the maximum CPU burst of every process, no timer preemption ever occurs and processes finish strictly in arrival order (FCFS)."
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
            check: {
              source: "GATE CSE 2018 · 1M",
              q: "Which condition of a critical-section solution ensures no thread waits indefinitely while others repeatedly enter?",
              options: ["Mutual Exclusion", "Progress", "Bounded Waiting", "Serializability"],
              answer: 2,
              why: "Bounded Waiting places an upper bound on how many times other processes can enter their critical sections after a process has requested entry."
            },
            a: [
              {
                id: "semaphores",
                tag: "PRIMITIVE",
                term: "Semaphores",
                note: "Integer variable accessed via atomic wait() [P] and signal() [V] operations.",
                check: {
                  source: "GATE CSE 2013 · 1M",
                  q: "A counting semaphore is initialized to 7. Then 20 P (wait) and 15 V (signal) operations complete. What is its final value?",
                  options: ["2", "7", "12", "-2"],
                  answer: 0,
                  why: "Each P decrements by 1 and each V increments by 1: 7 − 20 + 15 = 2."
                }
              },
              {
                id: "peterson",
                tag: "SOFTWARE LOCK",
                term: "Peterson's Solution",
                note: "Classic 2-process software mutual exclusion using shared flag[2] and turn variables.",
                check: {
                  source: "GATE CSE 2019 · 1M",
                  q: "On modern out-of-order processors, why can Peterson's software solution fail without memory barriers?",
                  options: [
                    "turn cannot hold two values",
                    "Processor/compiler may reorder independent loads and stores to flag[] and turn",
                    "It works only for 3 or more processes",
                    "It disables hardware interrupts"
                  ],
                  answer: 1,
                  why: "Hardware store buffers can reorder writing flag[i]=true and reading flag[j], allowing both processes to enter the critical section simultaneously unless a memory fence is issued."
                }
              }
            ]
          },
          {
            id: "deadlock",
            tag: "RESOURCE GRAPH",
            term: "Deadlock Handling",
            note: "Four Coffman conditions: Mutual Exclusion, Hold & Wait, No Preemption, Circular Wait.",
            check: {
              source: "GATE CSE 2016 · 1M",
              q: "Which statement about safe and unsafe states in Banker's Algorithm is TRUE?",
              options: [
                "Every unsafe state is already deadlocked",
                "A safe state can transition into deadlock if processes request max resources",
                "An unsafe state means deadlock may occur if processes request their declared maximums",
                "Safe sequences exist in all unsafe states"
              ],
              answer: 2,
              why: "Unsafe ≠ deadlock. An unsafe state simply lacks a guaranteed safe sequence if all processes claim their remaining maximum need; processes might still release resources early."
            }
          }
        ]
      },
      {
        id: "mem-mgmt",
        tag: "CORE 02",
        term: "Memory Management",
        note: "Virtual-to-physical address translation, fragmentation control, and demand paging.",
        q: "How does the OS map pages and decide what to evict?",
        check: {
          source: "GATE CSE 2020 · 1M",
          q: "Which memory allocation scheme completely eliminates external fragmentation?",
          options: ["Pure Segmentation", "Variable Partitioning", "Pure Paging", "Contiguous Dynamic Allocation"],
          answer: 2,
          why: "In pure paging, any free physical frame can be assigned to any logical page, eliminating external fragmentation (though internal fragmentation remains in the last page)."
        },
        a: [
          {
            id: "paging-tlb",
            tag: "TRANSLATION",
            term: "Paging & TLB",
            note: "Hardware associative cache for PTEs. EAT = h(t + m) + (1 − h)(t + 2m) for 1-level paging.",
            check: {
              source: "GATE CSE 2015 · 1M",
              q: "When a context switch occurs between two different processes, what must happen to a non-ASID tagged TLB?",
              options: [
                "Nothing; virtual addresses are globally unique",
                "The TLB must be flushed so stale VPN→PFN mappings are not used",
                "Only dirty bits are cleared",
                "Page size doubles automatically"
              ],
              answer: 1,
              why: "Without Address-Space Identifiers (ASIDs), identical virtual page numbers in the new process would falsely hit the previous process's physical frame translations."
            }
          },
          {
            id: "page-replacement",
            tag: "VIRTUAL MEMORY",
            term: "Page Replacement",
            note: "Eviction policies on page faults: FIFO, LRU (stack algorithm), and Optimal (Belady's min).",
            check: {
              source: "GATE CSE 2014 · 1M",
              q: "Increasing the number of allocated physical frames can increase the number of page faults under which algorithm?",
              options: ["LRU", "Optimal", "FIFO", "LFU with stack property"],
              answer: 2,
              why: "Belady's anomaly occurs in FIFO because the set of pages loaded with N frames is not guaranteed to be a subset of pages loaded with N+1 frames."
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
          source: "GATE CSE 2018 · 1M",
          q: "In a UNIX inode-based file system, which block allocation method supports fast random access without external fragmentation?",
          options: ["Contiguous allocation", "Linked list allocation", "Indexed allocation", "Tape sequential layout"],
          answer: 2,
          why: "Indexed allocation gathers all data block pointers inside the inode (direct + indirect blocks), giving O(1) random block lookup without contiguous disk space."
        },
        a: [
          {
            id: "disk-sched",
            tag: "I/O QUEUE",
            term: "Disk Scheduling",
            note: "Minimizing mechanical seek latency across cylinders: SSTF, SCAN, C-SCAN, LOOK.",
            check: {
              source: "GATE CSE 2017 · 1M",
              q: "Why does C-SCAN provide more uniform wait times than standard SCAN (Elevator)?",
              options: [
                "It never moves the disk arm",
                "It services requests in one sweep direction only, avoiding double-visiting middle cylinders immediately",
                "It always picks the shortest seek next",
                "It ignores cylinder boundaries"
              ],
              answer: 1,
              why: "In standard SCAN, cylinders just behind the reversing head wait nearly two full sweeps while middle cylinders are hit twice; C-SCAN treats tracks as a circular list."
            }
          }
        ]
      }
    ]
  }
};
