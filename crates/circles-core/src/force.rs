//! How much each one holds a network together, worked out from who is linked to whom.

/// The links the shortest paths may walk along. A network of a few hundred is walked from everyone.
/// Beyond that it starts from some of them, spread evenly, and what it finds is a close estimate: a
/// walk from each of thousands would take a second.
const WALKED: usize = 400_000;

/// The force of one, in three ways.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Force {
    /// How many they are linked to.
    pub links: u32,
    /// How few steps they are from everyone else, from 0 to 100, which is whoever is nearest to all.
    pub reach: u8,
    /// How often they stand on the shortest way between two others, from 0 to 100, which is whoever
    /// does so most.
    pub bridge: u8,
}

/// Whom each is linked to, one after the other.
struct Around {
    from: Vec<usize>,
    others: Vec<u32>,
}

impl Around {
    fn new(count: usize, links: &[(u32, u32)]) -> Self {
        let mut from = vec![0; count + 1];
        for &(one, other) in links {
            from[one as usize + 1] += 1;
            from[other as usize + 1] += 1;
        }
        for at in 0..count {
            from[at + 1] += from[at];
        }
        let mut next = from.clone();
        let mut others = vec![0; 2 * links.len()];
        for &(one, other) in links {
            for (one, other) in [(one, other), (other, one)] {
                others[next[one as usize]] = other;
                next[one as usize] += 1;
            }
        }
        Self { from, others }
    }

    fn of(&self, one: u32) -> &[u32] {
        &self.others[self.from[one as usize]..self.from[one as usize + 1]]
    }
}

/// The force of each of `count`, by number. A link joins two of them, and no two are joined twice.
///
/// The reach is the harmonic centrality, which is the sum of 1 over the steps to each other one. The
/// bridge is the betweenness centrality, by the algorithm of Brandes.
pub fn forces(count: usize, links: &[(u32, u32)]) -> Vec<Force> {
    let around = Around::new(count, links);
    // Someone with no link is nowhere on the way.
    #[expect(
        clippy::cast_possible_truncation,
        reason = "a book has far fewer people"
    )]
    let linked: Vec<u32> = (0..count as u32)
        .filter(|&one| !around.of(one).is_empty())
        .collect();
    let most = (WALKED / around.others.len().max(1)).max(1);
    let starts = linked.len().min(most);

    let (mut reach, mut bridge) = (vec![0.0; count], vec![0.0; count]);
    let mut steps = vec![u32::MAX; count];
    // How many shortest ways lead to each, and how much of what lies behind them goes through them.
    let (mut ways, mut behind) = (vec![0.0; count], vec![0.0; count]);
    let mut order: Vec<u32> = Vec::with_capacity(count);
    for at in 0..starts {
        let start = linked[at * linked.len() / starts];
        steps[start as usize] = 0;
        ways[start as usize] = 1.0;
        order.push(start);
        let mut next = 0;
        while let Some(&one) = order.get(next) {
            next += 1;
            let step = steps[one as usize] + 1;
            for &other in around.of(one) {
                if steps[other as usize] == u32::MAX {
                    steps[other as usize] = step;
                    reach[other as usize] += 1.0 / f64::from(step);
                    order.push(other);
                }
                if steps[other as usize] == step {
                    ways[other as usize] += ways[one as usize];
                }
            }
        }
        // The farthest first: each gives the ones before it their part.
        for &one in order[1..].iter().rev() {
            let one = one as usize;
            let part = (1.0 + behind[one]) / ways[one];
            for &before in around.of(one as u32) {
                if steps[before as usize] < steps[one] {
                    behind[before as usize] += ways[before as usize] * part;
                }
            }
            bridge[one] += behind[one];
        }
        for one in order.drain(..) {
            let one = one as usize;
            (steps[one], ways[one], behind[one]) = (u32::MAX, 0.0, 0.0);
        }
    }

    let (reach, bridge) = (of_the_most(&reach), of_the_most(&bridge));
    (0..count)
        .map(|one| Force {
            links: around.of(one as u32).len() as u32,
            reach: reach[one],
            bridge: bridge[one],
        })
        .collect()
}

/// Each as a part of the most there is, from 0 to 100.
fn of_the_most(all: &[f64]) -> Vec<u8> {
    let most = all.iter().copied().fold(0.0, f64::max);
    let part = |one: &f64| {
        if most > 0.0 {
            (100.0 * one / most).round() as u8
        } else {
            0
        }
    };
    all.iter().map(part).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn of(count: usize, links: &[(u32, u32)]) -> Vec<(u32, u8, u8)> {
        let all = forces(count, links).into_iter();
        all.map(|one| (one.links, one.reach, one.bridge)).collect()
    }

    #[test]
    fn the_one_in_the_middle_has_all_of_it() {
        // Three around one, and someone with no link.
        let star = of(5, &[(0, 1), (0, 2), (3, 0)]);
        assert_eq!(star[0], (3, 100, 100));
        assert!(star[1..4].iter().all(|&one| one == (1, 67, 0)));
        assert_eq!(star[4], (0, 0, 0));
    }

    #[test]
    fn who_joins_two_groups_is_a_bridge_with_few_links() {
        // Two groups of four, all linked, and one person who knows one of each.
        let mut links = Vec::new();
        for group in [0, 4] {
            for one in 0..4 {
                links.extend((one + 1..4).map(|other| (group + one, group + other)));
            }
        }
        links.extend([(0, 8), (4, 8)]);
        let all = of(9, &links);
        assert_eq!(all[8].0, 2);
        assert_eq!(all[8].2, 100);
        assert_eq!(all[1].2, 0);
        assert!(all[0].2 > 80 && all[0].2 < 100, "{all:?}");
    }

    #[test]
    fn everyone_the_same_and_nobody_at_all() {
        assert_eq!(of(0, &[]), []);
        assert_eq!(of(2, &[]), [(0, 0, 0); 2]);
        assert_eq!(of(3, &[(0, 1), (1, 2), (0, 2)]), [(2, 100, 0); 3]);
    }
}
