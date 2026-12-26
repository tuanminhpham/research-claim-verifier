"""Common argument rules for the local audit commands."""

import argparse
import sys


class AuditParser(argparse.ArgumentParser):
    """Require each long option to be explicit and appear at most once."""

    def __init__(self, *, description):
        super().__init__(description=description, allow_abbrev=False,
                         epilog="Use full option names. Supply each option at most once.")

    def parse_args(self, args=None, namespace=None):
        # Check before argparse's store actions can discard an earlier value.
        # All audit options have one long spelling. Leave positional arguments
        # after the end-of-options marker and values after '=' untouched.
        argv = sys.argv[1:] if args is None else list(args)
        seen = set()
        for token in argv:
            if token == "--":
                break
            if token.startswith("--"):
                option = token.partition("=")[0]
                if option in seen:
                    self.error(f"Repeated option {option}. Supply it only once.")
                seen.add(option)
        return super().parse_args(argv, namespace)
