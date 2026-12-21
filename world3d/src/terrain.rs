use bevy::{
    asset::RenderAssetUsages,
    prelude::*,
    render::mesh::{Indices, PrimitiveTopology},
};
use std::collections::BTreeMap;

#[derive(Default)]
struct Batch {
    positions: Vec<[f32; 3]>,
    normals: Vec<[f32; 3]>,
    colors: Vec<[f32; 4]>,
    indices: Vec<u32>,
}
impl Batch {
    fn block(&mut self, center: Vec3, size: Vec3, tint: LinearRgba) {
        // An orthographic camera above and south of the map never sees the
        // underside. Keep the side faces so the map can be inspected obliquely.
        for (normal, u, v, light) in [
            (Vec3::Y, Vec3::Z, Vec3::X, 1.),
            (Vec3::Z, Vec3::X, Vec3::Y, 0.70),
            (-Vec3::Z, Vec3::Y, Vec3::X, 0.56),
            (Vec3::X, Vec3::Y, Vec3::Z, 0.80),
            (-Vec3::X, Vec3::Z, Vec3::Y, 0.55),
        ] {
            let start = self.positions.len() as u32;
            for corner in [-u - v, u - v, u + v, -u + v] {
                self.positions
                    .push((center + (normal + corner) * size * 0.5).to_array());
                self.normals.push(normal.to_array());
                self.colors
                    .push([tint.red * light, tint.green * light, tint.blue * light, 1.]);
            }
            self.indices.extend([0, 1, 2, 0, 2, 3].map(|i| start + i));
        }
    }
    fn mesh(self) -> Mesh {
        Mesh::new(
            PrimitiveTopology::TriangleList,
            RenderAssetUsages::RENDER_WORLD,
        )
        .with_inserted_attribute(Mesh::ATTRIBUTE_POSITION, self.positions)
        .with_inserted_attribute(Mesh::ATTRIBUTE_NORMAL, self.normals)
        .with_inserted_attribute(Mesh::ATTRIBUTE_COLOR, self.colors)
        .with_inserted_indices(Indices::U32(self.indices))
    }
}
pub fn spawn(
    cmd: &mut Commands,
    meshes: &mut Assets<Mesh>,
    materials: &mut Assets<StandardMaterial>,
) {
    let mat = materials.add(StandardMaterial {
        unlit: true,
        ..default()
    });
    for (vault, data) in [
        (false, include_bytes!("../assets/wood.bin").as_slice()),
        (true, include_bytes!("../assets/vault.bin").as_slice()),
    ] {
        let mut chunks = BTreeMap::<(i32, i32), Batch>::new();
        for cell in data.chunks_exact(15) {
            let [x, z, y, w, d, h] = std::array::from_fn(|i| {
                i16::from_le_bytes([cell[2 * i], cell[2 * i + 1]]) as f32 / 384.
            });
            let color = Color::srgb_u8(cell[12], cell[13], cell[14]).to_linear();
            chunks
                .entry(((x / 6.) as i32, (z / 6.) as i32))
                .or_default()
                .block(Vec3::new(x, y + h * 0.5, z), Vec3::new(w, h, d), color);
        }
        for batch in chunks.into_values() {
            cmd.spawn((
                super::Floor(vault),
                Mesh3d(meshes.add(batch.mesh())),
                MeshMaterial3d(mat.clone()),
                Visibility::Hidden,
            ));
        }
    }
}
