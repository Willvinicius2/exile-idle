mod gait;
mod strike;
mod terrain;
use bevy::{asset::AssetMetaCheck, prelude::*, render::camera::ScalingMode};
use std::f32::consts::{PI, TAU};
use wasm_bindgen::prelude::wasm_bindgen;

#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_name=exileStep)]
    fn tick(dt: f32, ready: bool, cx: f32, cz: f32) -> Box<[f32]>;
}

#[derive(Component)]
struct Actor(usize);
#[derive(Component)]
struct Floor(bool);
#[derive(Component)]
struct Marker(usize);
#[derive(Component)]
struct Shade(usize);
#[derive(Component)]
struct Particle(usize);
#[derive(Component)]
struct Bone(usize, Quat, Vec3);
#[derive(Resource, Default)]
struct Frame(Vec<f32>);
#[derive(Clone, Copy, Default)]
struct Motion {
    position: Vec3,
    heading: f32,
    stride: f32,
    weight: f32,
    time: f32,
    ready: bool,
}
#[derive(Resource, Default)]
struct Cast([Motion; 7]);
#[derive(Resource)]
struct Follow(Vec3);
const HEIGHT: f32 = 9.0;
fn point(x: f32, z: f32) -> Vec3 {
    Vec3::new(x / 12., 0., z / 12.)
}
fn main() {
    App::new()
        .add_plugins(
            DefaultPlugins
                .set(WindowPlugin {
                    primary_window: Some(Window {
                        resolution: bevy::window::WindowResolution::default()
                            .with_scale_factor_override(1.),
                        canvas: Some("#world".into()),
                        fit_canvas_to_parent: true,
                        prevent_default_event_handling: false,
                        ..default()
                    }),
                    ..default()
                })
                .set(AssetPlugin {
                    file_path: ".".into(),
                    meta_check: AssetMetaCheck::Never,
                    ..default()
                }),
        )
        .insert_resource(ClearColor(Color::srgb(0.02, 0.05, 0.07)))
        .insert_resource(AmbientLight {
            color: Color::srgb(0.88, 0.93, 1.),
            brightness: 420.,
            ..default()
        })
        .insert_resource(Follow(point(117., 402.)))
        .init_resource::<Cast>()
        .init_resource::<Frame>()
        .add_systems(Startup, setup)
        .add_systems(Update, (bind, step, place, animate, glow).chain())
        .run();
}
fn setup(
    mut cmd: Commands,
    server: Res<AssetServer>,
    mut mesh: ResMut<Assets<Mesh>>,
    mut mats: ResMut<Assets<StandardMaterial>>,
) {
    cmd.spawn((
        Camera3d::default(),
        Msaa::Off,
        Projection::from(OrthographicProjection {
            scaling_mode: ScalingMode::FixedVertical {
                viewport_height: HEIGHT,
            },
            ..OrthographicProjection::default_3d()
        }),
        Transform::from_xyz(10., 12., 44.).looking_at(point(117., 402.), Vec3::Y),
    ));
    cmd.spawn((
        DirectionalLight {
            illuminance: 10500.,
            color: Color::srgb(1., 0.88, 0.71),
            shadows_enabled: false,
            ..default()
        },
        Transform::from_xyz(4., 9., 5.).looking_at(Vec3::ZERO, Vec3::Y),
    ));
    cmd.spawn((
        DirectionalLight {
            illuminance: 5700.,
            color: Color::srgb(0.26, 0.68, 1.),
            shadows_enabled: false,
            ..default()
        },
        Transform::from_xyz(-4., 2., -5.).looking_at(Vec3::ZERO, Vec3::Y),
    ));
    cmd.spawn((
        PointLight {
            range: 5.,
            intensity: 0.,
            shadows_enabled: false,
            ..default()
        },
        Transform::default(),
    ));
    terrain::spawn(&mut cmd, &mut mesh, &mut mats);
    let shade = mesh.add(Cylinder::new(0.49, 0.012));
    let shade_mat = mats.add(StandardMaterial {
        base_color: Color::srgba(0.018, 0.013, 0.055, 0.45),
        alpha_mode: AlphaMode::Blend,
        unlit: true,
        ..default()
    });
    for i in 0..7 {
        cmd.spawn((
            Shade(i),
            Mesh3d(shade.clone()),
            MeshMaterial3d(shade_mat.clone()),
            Visibility::Hidden,
        ));
        cmd.spawn((
            Actor(i),
            SceneRoot(server.load("world3d/assets/ranger.glb#Scene0")),
            Visibility::Hidden,
        ));
    }
    let gem = mesh.add(Sphere::new(0.08).mesh().ico(0).unwrap());
    let ring = mesh.add(
        Torus::new(0.52, 0.56)
            .mesh()
            .major_resolution(32)
            .minor_resolution(5),
    );
    let light = |color: Color| StandardMaterial {
        unlit: true,
        base_color: color,
        ..default()
    };
    let amber = mats.add(light(Color::srgb(1., 0.69, 0.18)));
    let frost = mats.add(light(Color::srgb(0.13, 0.94, 1.)));
    for i in 0..15 {
        cmd.spawn((
            Marker(i),
            Mesh3d(ring.clone()),
            MeshMaterial3d(if i == 0 { frost.clone() } else { amber.clone() }),
            Visibility::Hidden,
        ));
    }
    for i in 0..36 {
        cmd.spawn((
            Particle(i),
            Mesh3d(gem.clone()),
            MeshMaterial3d(if i % 3 == 0 {
                amber.clone()
            } else {
                frost.clone()
            }),
            Visibility::Hidden,
        ));
    }
}
fn bind(
    mut commands: Commands,
    actors: Query<&Actor>,
    parents: Query<&ChildOf>,
    nodes: Query<(Entity, &Name, &Transform), Added<Name>>,
    skins: Query<Entity, Added<MeshMaterial3d<StandardMaterial>>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
) {
    for (e, n, t) in &nodes {
        if n.as_str() == "SentinelRig" || n.as_str() == "Sentinel" {
            continue;
        }
        if let Some(a) = parents.iter_ancestors(e).find_map(|p| actors.get(p).ok()) {
            commands
                .entity(e)
                .insert(Bone(a.0, t.rotation, t.translation));
        }
    }
    for e in &skins {
        if let Some(a) = parents.iter_ancestors(e).find_map(|p| actors.get(p).ok()) {
            if a.0 != 0 {
                commands
                    .entity(e)
                    .insert(MeshMaterial3d(materials.add(StandardMaterial {
                        base_color: Color::srgb(0.44, 0.1, 0.52),
                        metallic: 0.42,
                        ..default()
                    })));
            }
        }
    }
}
fn step(time: Res<Time>, mut frame: ResMut<Frame>, bones: Query<&Bone>, follow: Res<Follow>) {
    frame.0 = tick(
        time.delta_secs().min(0.075),
        bones.iter().any(|b| b.0 == 0),
        follow.0.x * 12.,
        follow.0.z * 12.,
    )
    .into_vec();
}
fn place(
    frame: Res<Frame>,
    mut cast: ResMut<Cast>,
    mut follow: ResMut<Follow>,
    mut actors: Query<(&Actor, &mut Transform, &mut Visibility)>,
    mut floor: Query<(&Floor, &mut Visibility), Without<Actor>>,
    mut camera: Single<&mut Transform, (With<Camera3d>, Without<Actor>)>,
) {
    let f = &frame.0;
    let dt = f[0];
    for (which, mut v) in &mut floor {
        if (*v == Visibility::Visible) == (which.0 == (f[1] > 0.)) {
            continue;
        }
        *v = if which.0 == (f[1] > 0.) {
            Visibility::Visible
        } else {
            Visibility::Hidden
        };
    }
    for (a, mut t, mut vis) in &mut actors {
        let m = &mut cast.0[a.0];
        let off = 6 + a.0 * 3;
        let mut pos = point(f[off], f[off + 1]);
        let screen = Quat::from_rotation_y(-PI / 6.) * (pos - follow.0);
        let beyond_view = screen.x.abs() > HEIGHT * 0.5 * f[5] + 2. || screen.z.abs() > 8.5;
        if f[off + 2] < 0. || (a.0 != 0 && beyond_view) {
            *vis = Visibility::Hidden;
            m.ready = false;
            continue;
        }
        *vis = Visibility::Visible;
        if m.ready && pos.distance_squared(m.position) < 4. {
            pos = m.position.lerp(pos, 1. - (-dt * 32.).exp());
        }
        let delta = pos - m.position;
        let dist = delta.length();
        let teleport = !m.ready || dist > 2.;
        if teleport {
            m.heading = 0.5;
            m.position = pos;
            m.ready = true;
        }
        let mut heading = m.heading;
        if dist > 0.001 && !teleport {
            heading = delta.x.atan2(delta.z);
        }
        if a.0 == 0 && f[2] > 0. {
            heading = f[4];
        }
        if a.0 > 0 && pos.distance(point(f[6], f[7])) < 2.1 {
            let look = point(f[6], f[7]) - pos;
            heading = look.x.atan2(look.z);
        }
        let turn = heading - m.heading;
        m.heading += turn.sin().atan2(turn.cos()) * (1. - (-dt * 18.).exp());
        if !teleport {
            m.stride = (m.stride + dist * TAU / gait::CYCLE) % TAU;
        }
        let moving = if teleport {
            0.
        } else if dt > 0. {
            (dist / (dt * 3.5)).min(1.)
        } else {
            m.weight
        };
        m.weight += (moving - m.weight) * (1. - (-dt * 15.).exp());
        m.time += dt;
        m.position = pos;
        t.translation = pos;
        if a.0 == 0 && f[2] == 3. {
            t.translation.y = (f[3] * TAU).sin().max(0.) * 0.84;
        }
        t.rotation = Quat::from_rotation_y(m.heading);
        if a.0 == 0 {
            t.translation +=
                Quat::from_rotation_y(m.heading) * Vec3::Z * strike::pose(f[2] as u8, f[3])[11];
        } else if f[off + 2] > 0. {
            let recoil = (PI * f[off + 2] / 0.18).sin().max(0.);
            t.translation += (pos - point(f[6], f[7])).normalize_or_zero() * recoil * 0.38;
            t.rotate_local_x(-0.35 * recoil);
        }
        t.scale = Vec3::splat(if a.0 == 0 {
            1.
        } else {
            0.85 + 0.07 * (a.0 % 3) as f32
        });
    }
    let mut target = cast.0[0].position;
    let half = (HEIGHT * 0.5 * f[5]).min(7.);
    target.x = target.x.clamp(half, 60. - half);
    target.z = target.z.clamp(4., 36.);
    follow.0 = if follow.0.distance(target) > 5. {
        target
    } else {
        follow.0.lerp(target, 1. - (-dt * 9.).exp())
    };
    **camera = Transform::from_translation(follow.0 + Vec3::new(6., 16., 10.392305))
        .looking_at(follow.0, Vec3::Y);
}
fn animate(frame: Res<Frame>, cast: Res<Cast>, mut joints: Query<(&Name, &Bone, &mut Transform)>) {
    let f = &frame.0;
    for (n, b, mut t) in &mut joints {
        let m = cast.0[b.0];
        if !m.ready {
            continue;
        }
        let p = m.stride;
        let w = m.weight;
        let side = if n.ends_with('L') { -1. } else { 1. };
        let phase = p + if side < 0. { PI } else { 0. };
        let stride = phase.sin() * w;

        let beat = if b.0 == 0 { f[3] } else { 0. };
        let k = strike::pose(f[2] as u8, beat);
        let breathe = (m.time * 3.1).sin();
        let hip = gait::hips(p, w, 0., breathe) - k[10];
        let [thigh, shin, boot] = gait::leg(phase, w, hip);
        let mut rot = Vec3::ZERO;
        t.translation = b.2;
        match n.as_str() {
            "Hips" => {
                t.translation.y += hip;
                rot.y = 0.13 * p.sin() * w + k[1];
            }
            "Spine" => {
                rot.x = 0.18 * w + 0.024 * breathe + k[3];
                rot.y = -0.3 * p.sin() * w + k[2];
            }
            "Helm" => {
                rot.x = -0.1 * w - k[3] * 0.51;
                rot.y = 0.15 * w * p.sin() - 0.52 * (k[1] + k[2]);
            }
            "ThighL" | "ThighR" => rot.x = thigh,
            "ShinL" | "ShinR" => rot.x = shin,
            "BootL" | "BootR" => rot.x = boot,
            "ArmL" | "ArmR" => {
                rot.z = side * 0.22;
                rot.x = 0.48 * stride - 0.12 + 0.04 * breathe;
                if side > 0. {
                    rot.x += k[4];
                    rot.z += k[5];
                } else {
                    rot.x += k[9];
                    rot.z -= 0.25 * k[9].abs();
                }
            }
            "WristL" | "WristR" => rot.x = -0.48 - 0.47 * w + if side > 0. { k[6] } else { 0. },
            "HandR" => {
                rot.x = 0.67 + k[7];
                rot.y = k[8];
            }
            "Mantle" => {
                rot.x = -0.15 - 0.54 * w + 0.08 * (m.time * 5.).sin();
                rot.z = 0.08 * (m.time * 3.).sin() - 0.48 * k[2];
            }
            _ => continue,
        }
        t.rotation = b.1 * Quat::from_euler(EulerRot::YXZ, rot.y, rot.x, rot.z);
    }
}
fn glow(
    frame: Res<Frame>,
    cast: Res<Cast>,
    mut flash: Single<(&mut PointLight, &mut Transform), (Without<Marker>, Without<Particle>)>,
    mut shadows: Query<
        (&Shade, &mut Transform, &mut Visibility),
        (Without<Particle>, Without<Marker>, Without<PointLight>),
    >,
    mut rings: Query<(&Marker, &mut Transform, &mut Visibility)>,
    mut sparks: Query<(&Particle, &mut Transform, &mut Visibility), Without<Marker>>,
) {
    let f = &frame.0;
    let hero = cast.0[0];
    for (id, mut t, mut v) in &mut shadows {
        let actor = cast.0[id.0];
        *v = if actor.ready {
            Visibility::Visible
        } else {
            Visibility::Hidden
        };
        t.translation = actor.position + Vec3::new(-0.07, 0.022, -0.08);
    }
    let (light, loc) = &mut *flash;
    let action = f[2] as u8;
    let pulse = (1. - (f[3] - 0.49).abs() * 4.5).max(0.);
    light.intensity = if action == 0 { 0. } else { pulse * 2200. };
    light.color = match action {
        2 => Color::srgb(0.23, 0.67, 1.),
        4 => Color::srgb(0.05, 1., 0.8),
        _ => Color::srgb(1., 0.34, 0.055),
    };
    loc.translation =
        hero.position + Vec3::Y * 1.35 + Quat::from_rotation_y(hero.heading) * Vec3::Z * 1.15;
    for (m, mut t, mut v) in &mut rings {
        let k = 27 + m.0 * 2;
        if m.0 > 0 && f[k] < 0. {
            *v = Visibility::Hidden;
            continue;
        }
        *v = Visibility::Visible;
        let mut pos = if m.0 == 0 {
            hero.position
        } else {
            point(f[k], f[k + 1])
        };
        pos.y = 0.045;
        t.translation = pos;
        t.scale = Vec3::splat(1. + 0.11 * (hero.time * 4.).sin());
    }
    for (i, mut t, mut v) in &mut sparks {
        let n = i.0 as f32;
        let p = f[3];
        let r = n / 36.;
        let a = r * TAU;
        t.rotation = Quat::IDENTITY;
        if action == 1 || action == 4 {
            let q = ((p - 0.30) / 0.35).clamp(0., 1.);
            if q <= 0. || q >= 1. {
                *v = Visibility::Hidden;
                continue;
            }
            *v = Visibility::Visible;
            let sign = if action == 1 { 1. } else { -1. };
            let sweep = (q * 1.45 - 0.45 * r).clamp(0., 1.);
            let theta = hero.heading + sign * (1.55 - 3.1 * sweep);
            let dir = Vec3::new(theta.sin(), 0., theta.cos());
            t.translation =
                hero.position + dir * 2.05 + Vec3::Y * (1.23 + sign * (0.5 - sweep) * 1.06);
            t.rotation = Quat::from_rotation_y(theta) * Quat::from_rotation_z(0.33);
            let fade = (q * PI).sin() * (1. - r);
            t.scale = Vec3::new(1.4, fade * 1.28, fade * 0.62);
            continue;
        }
        let offset = match f[2] as u32 {
            2 => {
                let end = point(f[57], f[58]) - hero.position;
                end * r
                    + Vec3::new(
                        0.11 * (n * 0.45 + p * 31.).cos(),
                        1.25 + 0.14 * (n * 0.56 - p * 64.).sin(),
                        0.,
                    )
            }
            3 if p >= 0.5 => {
                Vec3::new(a.cos(), 0., a.sin()) * (p - 0.5).sqrt() * 6.
                    + Vec3::Y * (0.1 + 0.42 * (p * TAU).sin().abs() * (n * 5.).sin().abs())
            }
            _ if i.0 < 12 => Vec3::new(
                9. * (a * 9. + hero.time * 0.04).sin(),
                0.4 + (n + hero.time).sin() * 0.26,
                6. * (a * 7.).cos(),
            ),
            _ => {
                *v = Visibility::Hidden;
                continue;
            }
        };
        *v = Visibility::Visible;
        t.translation = if f[2] == 0. || f[2] == 3. && p < 0.5 {
            Vec3::new(
                10. * (hero.position.x / 10.).floor(),
                0.,
                10. * (hero.position.z / 10.).floor(),
            ) + offset
        } else {
            hero.position + offset
        };
        t.scale = Vec3::splat(if f[2] == 0. || f[2] == 3. && p < 0.5 {
            0.23
        } else {
            0.48 + 0.7 * (p * PI).sin()
        });
    }
}
