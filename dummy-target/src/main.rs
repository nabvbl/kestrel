//! Safe offline test target for Kestrel.
//! Holds a static pointer to a heap-allocated #[repr(C)] PlayerStats struct
//! so ASLR pointer scanning & .kestrel profile reloading can be verified across restarts.
//! Commands: 1 = spend cash, 2 = earn gems, 3 = take damage, p = print, q = quit.
use std::io::{self, BufRead, Write};
use std::sync::atomic::{AtomicUsize, Ordering};

#[repr(C)]
#[derive(Debug)]
struct PlayerStats {
    cash: i32,
    gems: i32,
    xp: i64,
    health: f32,
}

static STATS_PTR: AtomicUsize = AtomicUsize::new(0);

fn print_info(stats: &PlayerStats) {
    let base = stats as *const PlayerStats as usize;
    println!("PID: {}", std::process::id());
    println!(
        "Static STATS_PTR @ 0x{:X} -> 0x{:X}",
        &STATS_PTR as *const _ as usize, base
    );
    println!(
        "  cash   (i32) @ 0x{:X} = {}",
        &stats.cash as *const _ as usize, stats.cash
    );
    println!(
        "  gems   (i32) @ 0x{:X} = {}",
        &stats.gems as *const _ as usize, stats.gems
    );
    println!(
        "  xp     (i64) @ 0x{:X} = {}",
        &stats.xp as *const _ as usize, stats.xp
    );
    println!(
        "  health (f32) @ 0x{:X} = {}",
        &stats.health as *const _ as usize, stats.health
    );
}

fn main() {
    // Heap-allocate PlayerStats and store its address in a static pointer inside dummy-target.exe.
    let ptr = Box::into_raw(Box::new(PlayerStats {
        cash: 1000,
        gems: 50,
        xp: 2500,
        health: 100.0,
    }));
    STATS_PTR.store(ptr as usize, Ordering::SeqCst);

    println!(
        "Kestrel dummy target. Commands: 1=spend cash, 2=earn gems, 3=take damage, p=print, q=quit"
    );
    unsafe { print_info(&*ptr) };

    let stdin = io::stdin();
    loop {
        print!("> ");
        let _ = io::stdout().flush();
        let mut line = String::new();
        if stdin.lock().read_line(&mut line).unwrap_or(0) == 0 {
            break;
        }
        let stats = unsafe { &mut *(STATS_PTR.load(Ordering::SeqCst) as *mut PlayerStats) };
        // Volatile reads/writes keep the optimizer from caching values across commands.
        match line.trim() {
            "1" => unsafe {
                let v = std::ptr::read_volatile(&stats.cash);
                std::ptr::write_volatile(&mut stats.cash, v - 100);
            },
            "2" => unsafe {
                let v = std::ptr::read_volatile(&stats.gems);
                std::ptr::write_volatile(&mut stats.gems, v + 5);
            },
            "3" => unsafe {
                let v = std::ptr::read_volatile(&stats.health);
                std::ptr::write_volatile(&mut stats.health, (v - 12.5).max(0.0));
            },
            "p" => {}
            "q" => break,
            _ => {
                println!("unknown command");
                continue;
            }
        }
        unsafe {
            println!(
                "cash={} gems={} xp={} health={}",
                std::ptr::read_volatile(&stats.cash),
                std::ptr::read_volatile(&stats.gems),
                std::ptr::read_volatile(&stats.xp),
                std::ptr::read_volatile(&stats.health)
            );
        }
    }

    let raw = STATS_PTR.swap(0, Ordering::SeqCst) as *mut PlayerStats;
    if !raw.is_null() {
        unsafe { drop(Box::from_raw(raw)) };
    }
}
