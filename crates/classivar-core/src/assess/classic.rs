//! What the ACMG/AMP 2015 combining table gives, from the class its rows give on each side.

use crate::model::Class;

/// Every strength a criterion can hold has a row (the loader refuses Very Strong
/// benign), so the table always gives a class.
pub(super) fn classic_class(sides: (Option<Class>, Option<Class>)) -> Class {
    match sides {
        // If both sides are met, the 2015 guidance says VUS.
        (Some(_), Some(_)) | (None, None) => Class::Vus,
        (Some(class), None) | (None, Some(class)) => class,
    }
}
