use super::window::{draw, open};
use crate::settings::{self, Appearance, Density, Picture, TextSize};
use gpui::TestAppContext;
use gpui_kit::{AppContext, BorrowAppContext, component::ThemeMode, px, size};

#[gpui::test]
fn appearance_updates_all_workbenches_without_changing_the_case(cx: &mut TestAppContext) {
    let (first, vcx) = open(cx, ThemeMode::Light);
    first.update_in(vcx, |this, window, cx| this.load_real_case(window, cx));
    let before = first.read_with(vcx, |this, cx| this.case_file(cx));
    let (second_handle, second) = vcx
        .update(|_, cx| {
            gpui_kit::open_window(Default::default(), cx, |window, cx| {
                cx.new(|cx| super::super::Workbench::new(classivar_core::RuleSet::builtin().unwrap(), window, cx))
            })
        })
        .unwrap();
    for text_size in TextSize::ALL {
        for density in Density::ALL {
            vcx.update(|_, cx| {
                cx.update_global::<Appearance, _>(|state, _| {
                    state.preferences.text_size = *text_size;
                    state.preferences.density = *density;
                    state.preferences.picture = Picture::Track;
                });
                settings::apply(cx);
            });
            for dimensions in [(1240., 900.), (960., 600.)] {
                vcx.simulate_resize(size(px(dimensions.0), px(dimensions.1)));
                draw(vcx);
                vcx.update(|_, cx| second_handle.update(cx, |_, window, cx| window.draw(cx).clear(cx)).unwrap());
                first.read_with(vcx, |this, cx| {
                    assert_eq!(this.case_file(cx), before);
                    assert_eq!(this.picture, Picture::Track);
                });
                assert_eq!(second.read_with(vcx, |this, _| this.picture), Picture::Track);
            }
        }
    }
}
