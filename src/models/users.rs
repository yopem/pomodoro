use laravel::db;
use nid::Nanoid;

pub async fn provision(subject: String) -> laravel::Result<String> {
    let id = Nanoid::<21>::new().to_string();
    db::query!("INSERT INTO users (id, issuer, subject) VALUES ({id}, 'https://accounts.yopem.com', {subject}) ON CONFLICT (issuer, subject) DO UPDATE SET subject = EXCLUDED.subject RETURNING id")
 .scalar::<String>().await?.ok_or_else(|| laravel::abort(503))
}
