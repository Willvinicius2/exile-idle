// Solve the thigh and shin in the sagittal plane. During stance the foot
// travels backwards at the root's forward speed. During swing it clears the floor.
use std::f32::consts::{FRAC_PI_2, PI, TAU};
pub const CYCLE: f32 = 2.65;
const CONTACT: f32 = 0.36;
pub fn hips(p: f32, w: f32, slam: f32, breath: f32) -> f32 {
    -0.014 + 0.009 * breath * (1. - w) - w * (0.055 + 0.043 * (p * 2.).cos()) - 0.11 * slam
}
pub fn leg(p: f32, w: f32, offset: f32) -> [f32; 3] {
    let phase = ((p - FRAC_PI_2) / TAU + CONTACT * 0.5).rem_euclid(1.);
    let half = CYCLE * CONTACT * 0.5;
    let (reach, lift) = if phase < CONTACT {
        (half - CYCLE * phase, 0.)
    } else {
        let u = (phase - CONTACT) / (1. - CONTACT);
        let bend = (PI * u).sin();
        (
            -half * (PI * u).cos() - 0.14 * (TAU * u).sin(),
            0.28 * bend * bend,
        )
    };
    let x = reach * w;
    let y = 0.836 + offset - lift * w;
    let (a, b) = (0.403, 0.433);
    let knee = ((x * x + y * y - a * a - b * b) / (2. * a * b))
        .clamp(-1., 1.)
        .acos();
    let thigh = -x.atan2(y) - (b * knee.sin()).atan2(a + b * knee.cos());
    [thigh, knee, -thigh - knee + 0.8 * lift * w]
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn stance_is_planted() {
        for i in -12..=12 {
            let t = i as f32 / 100.;
            let p = FRAC_PI_2 + TAU * t;
            let offset = hips(p, 1., 0., 0.);
            let [a, b, c] = leg(p, 1., offset);
            let foot = -0.403 * a.sin() - 0.433 * (a + b).sin();
            assert!((foot + CYCLE * t).abs() < 0.002);
            assert!((0.403 * a.cos() + 0.433 * (a + b).cos() - 0.836 - offset).abs() < 0.003);
            assert!((a + b + c).abs() < 0.001);
        }
    }
    #[test]
    fn continuous_through_wrap() {
        for i in 0..2000 {
            let p = i as f32 * TAU / 1000.;
            let get = |q| leg(q, 1., hips(q, 1., 0., 0.));
            for (a, b) in get(p).into_iter().zip(get(p + 0.001)) {
                assert!(a.is_finite() && (a - b).abs() < 0.05);
            }
        }
    }
}
