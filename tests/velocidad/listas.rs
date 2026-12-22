fn main() {
    let xs: Vec<i64> = (1..=1_000_000).collect();
    let mut t = 0;
    for _ in 0..20 { t = std::hint::black_box(&xs).iter().filter(|x| *x % 2 == 0).map(|x| x * 3).fold(0, |a, b| (a + b) % 1_000_003) }
    println!("{t}");
}
