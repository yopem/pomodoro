use sea_orm_migration::prelude::*;

mod m20261108_000001_create_persistence;
mod m20261108_000002_add_session_refresh_lease;

pub struct Migrator;

#[async_trait::async_trait]
impl MigratorTrait for Migrator {
    fn migrations() -> Vec<Box<dyn MigrationTrait>> {
        vec![
            Box::new(m20261108_000001_create_persistence::Migration),
            Box::new(m20261108_000002_add_session_refresh_lease::Migration),
        ]
    }
}
