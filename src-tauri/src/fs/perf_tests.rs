use super::*;
use crate::fs::folder_size::calculate_dir_size;
use crate::search::{fuzzy_rank, index_directory_sync};
use std::fs::{self, File};
use std::sync::atomic::AtomicU64;
use std::time::Instant;
use tempfile::tempdir;

fn make_synthetic_entries(count: usize) -> Vec<FileEntry> {
    (0..count)
        .map(|i| {
            // Mix numbers and extensions to exercise natural_cmp + folders-first
            let rev = count - i;
            let is_dir = i % 10 == 0;
            let name = if is_dir {
                format!("Folder {rev}")
            } else {
                format!("Document {rev}.txt")
            };
            FileEntry {
                name,
                path: format!(r"C:\bench\{rev}"),
                is_dir,
                size: if is_dir { 0 } else { (i as u64) * 17 + 128 },
                modified_ms: Some(1_700_000_000_000 + (rev as i64) * 1000),
                extension: if is_dir { None } else { Some("txt".to_string()) },
                file_type: if is_dir {
                    "Folder".to_string()
                } else {
                    "Text File".to_string()
                },
                is_hidden: false,
                is_system: false,
                is_symlink: false,
            }
        })
        .collect()
}

#[test]
fn test_perf_list_and_sort_5000_files() {
    let dir = tempdir().expect("create tempdir");
    for d in 0..50 {
        fs::create_dir(dir.path().join(format!("Folder_{d:02}"))).expect("create folder");
    }
    for i in 0..5000 {
        File::create(dir.path().join(format!("file_{i:04}.txt"))).expect("create file");
    }

    let start = Instant::now();
    let (entries, skipped) =
        read_directory_entries(dir.path(), false, SortField::Name, SortDirection::Asc)
            .expect("list 5050 entries");
    let elapsed = start.elapsed();

    assert_eq!(skipped, 0);
    assert_eq!(entries.len(), 5050);
    assert!(entries[0].is_dir);
    let secs = elapsed.as_secs_f64().max(0.000_001);
    let rate = entries.len() as f64 / secs;
    println!(
        "[perf] list+sort 5,050 entries: {:.2} ms ({:.0} entries/sec)",
        elapsed.as_secs_f64() * 1000.0,
        rate
    );
    assert!(
        elapsed.as_secs_f64() < 5.0,
        "Expected 5,050-entry scan+sort in <5s, took {:.2}s",
        elapsed.as_secs_f64()
    );
}

#[test]
fn test_perf_fuzzy_search_5000_files() {
    let dir = tempdir().expect("create tempdir");
    for d in 0..25 {
        let sub = dir.path().join(format!("dept_{d:02}"));
        fs::create_dir(&sub).expect("create subdir");
        for f in 0..200 {
            let name = if d == 12 && f == 42 {
                "annual_report_2026_final.pdf".to_string()
            } else {
                format!("img_{d:02}_{f:03}.png")
            };
            File::create(sub.join(name)).expect("create file");
        }
    }

    let idx_start = Instant::now();
    let indexed = index_directory_sync(dir.path(), 50_000);
    let idx_elapsed = idx_start.elapsed();
    assert!(indexed.len() >= 5000);

    let q_start = Instant::now();
    let r1 = fuzzy_rank(&indexed, "report", 50);
    let r2 = fuzzy_rank(&indexed, "2026", 50);
    let r3 = fuzzy_rank(&indexed, "img_12_04", 50);
    let q_elapsed = q_start.elapsed();

    assert!(!r1.is_empty());
    assert_eq!(r1[0].entry.name, "annual_report_2026_final.pdf");
    assert!(!r2.is_empty());
    assert_eq!(r2[0].entry.name, "annual_report_2026_final.pdf");
    assert!(!r3.is_empty());

    println!(
        "[perf] index 5,025 items: {:.2} ms | 3 fuzzy queries total: {:.2} ms ({:.2} ms/query)",
        idx_elapsed.as_secs_f64() * 1000.0,
        q_elapsed.as_secs_f64() * 1000.0,
        q_elapsed.as_secs_f64() * 1000.0 / 3.0
    );
}

#[test]
fn test_perf_parallel_sort_speedup_vs_sequential() {
    let original = make_synthetic_entries(25_000);
    let mut seq = original.clone();
    let mut par = original;

    let seq_start = Instant::now();
    seq.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| natural_cmp(&a.name, &b.name))
    });
    let seq_ms = seq_start.elapsed().as_secs_f64() * 1000.0;

    let par_start = Instant::now();
    sort_entries(&mut par, SortField::Name, SortDirection::Asc);
    let par_ms = par_start.elapsed().as_secs_f64() * 1000.0;

    assert_eq!(seq.len(), par.len());
    assert_eq!(seq[0].name, par[0].name);
    assert_eq!(seq.last().unwrap().name, par.last().unwrap().name);

    let speedup = if par_ms > 0.0 { seq_ms / par_ms } else { 1.0 };
    println!(
        "[perf] 25,000-entry natural sort: sequential={seq_ms:.2} ms | rayon parallel={par_ms:.2} ms ({speedup:.2}x)"
    );
}

#[test]
#[ignore]
fn bench_50k_files_scan_sort_and_search() {
    let dir = tempdir().expect("create 50k tempdir");
    for i in 0..50_000 {
        let name = if i == 42_420 {
            "quarterly_financial_report_2026.pdf".to_string()
        } else {
            format!("item_{i:05}.dat")
        };
        File::create(dir.path().join(name)).expect("create 50k file");
    }

    // 1. Blink scan + parallel natural sort
    let t_list = Instant::now();
    let (entries, skipped) =
        read_directory_entries(dir.path(), false, SortField::Name, SortDirection::Asc)
            .expect("blink 50k list");
    let blink_list_ms = t_list.elapsed().as_secs_f64() * 1000.0;
    assert_eq!(skipped, 0);
    assert_eq!(entries.len(), 50_000);

    // 2. Blink index + 10 fuzzy queries
    let t_idx = Instant::now();
    let indexed = index_directory_sync(dir.path(), 100_000);
    let blink_idx_ms = t_idx.elapsed().as_secs_f64() * 1000.0;

    let queries = [
        "report",
        "2026",
        "quarterly",
        "item_499",
        "item_1234",
        "financial",
        "item_000",
        "dat",
        "item_2500",
        "report_2026",
    ];
    let t_q = Instant::now();
    for q in &queries {
        let res = fuzzy_rank(&indexed, q, 50);
        assert!(!res.is_empty());
    }
    let avg_query_ms = (t_q.elapsed().as_secs_f64() * 1000.0) / queries.len() as f64;

    // 3. Blink folder size
    let active = AtomicU64::new(1);
    let t_sz = Instant::now();
    let (_bytes, count) = calculate_dir_size(dir.path(), &active, 1).expect("folder size");
    let blink_size_ms = t_sz.elapsed().as_secs_f64() * 1000.0;
    assert_eq!(count, 50_000);

    // 4. Baseline Windows PowerShell Get-ChildItem + Sort-Object Name on the same 50k folder
    let ps_cmd = format!(
        "(Get-ChildItem -LiteralPath '{}' -Force | Sort-Object Name).Count",
        dir.path().to_string_lossy().replace('\'', "''")
    );
    let t_ps = Instant::now();
    let ps_out = std::process::Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", &ps_cmd])
        .output()
        .expect("run powershell baseline");
    let ps_ms = t_ps.elapsed().as_secs_f64() * 1000.0;
    assert!(ps_out.status.success());

    let speedup = if blink_list_ms > 0.0 {
        ps_ms / blink_list_ms
    } else {
        1.0
    };

    println!("\n=== Blink Explorer 50,000-File Release Benchmark ===");
    println!("Blink list+natural sort (50,000 files): {blink_list_ms:.2} ms");
    println!("PowerShell Get-ChildItem | Sort-Object : {ps_ms:.2} ms");
    println!("Blink speedup vs PowerShell            : {speedup:.2}x faster");
    println!("Blink search index (50,000 files)      : {blink_idx_ms:.2} ms");
    println!("Blink fuzzy search (avg / query)       : {avg_query_ms:.2} ms");
    println!("Blink folder size scan (50,000 files)  : {blink_size_ms:.2} ms");
}
