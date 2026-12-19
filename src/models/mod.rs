use std::fmt;

pub mod users;
pub mod workspaces;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DbError {
    Conflict,
    InvalidData,
    WorkspaceTooLarge,
    NotFound,
    RevisionExhausted,
    Database,
}

impl fmt::Display for DbError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(match self {
            Self::Conflict => "conflict",
            Self::InvalidData => "invalid data",
            Self::WorkspaceTooLarge => "workspace too large",
            Self::NotFound => "not found",
            Self::RevisionExhausted => "revision exhausted",
            Self::Database => "database error",
        })
    }
}

impl std::error::Error for DbError {}

impl From<laravel::Error> for DbError {
    fn from(error: laravel::Error) -> Self {
        if laravel::db::is_unique_violation(&error) {
            Self::Conflict
        } else {
            Self::Database
        }
    }
}
